// HTTP-level end-to-end test for PeopleHub.
//
// Run this only against a disposable database. It creates organizations,
// accounts, employees, leave requests, and document rows. Start the app with
// RATE_LIMIT_DISABLED=true when running the full suite repeatedly.
//
//   npm run test:e2e
//
import assert from "node:assert/strict";

const base = process.env.E2E_BASE_URL || "http://localhost:3001";
const stamp = Date.now().toString(36);
const passwords = {
  owner: "OwnerPass!2026x",
  owner2: "OwnerTwo!2026x",
  admin: "AdminPass!2026x",
  adminTemp: "AdminTemp!2026x",
  hr: "HrPass!2026xx",
  hrTemp: "HrTemp!2026x",
  employee: "Employee!2026x",
};
const email = {
  owner: `owner.${stamp}@example.com`,
  ownerB: `owner.b.${stamp}@example.com`,
  admin: `admin.${stamp}@example.com`,
  hr: `hr.${stamp}@example.com`,
  employee: `employee.${stamp}@example.com`,
};

class Session {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }

  ingest(response) {
    const setCookies =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [];

    for (const setCookie of setCookies) {
      const first = setCookie.split(";")[0];
      const separator = first.indexOf("=");
      if (separator < 0) continue;

      const name = first.slice(0, separator);
      const value = first.slice(separator + 1);

      if (!value) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }

  cookieHeader() {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  async raw(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const cookie = this.cookieHeader();
    if (cookie) headers.set("cookie", cookie);

    let body = options.body;
    if (options.json !== undefined) {
      headers.set("content-type", "application/json");
      body = JSON.stringify(options.json);
    }

    const response = await fetch(`${base}${path}`, {
      method: options.method || "GET",
      headers,
      body,
      redirect: "manual",
    });

    this.ingest(response);
    return response;
  }

  async request(path, options = {}) {
    const response = await this.raw(path, options);
    const contentType = response.headers.get("content-type") || "";
    let data = null;
    let text = "";

    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      text = await response.text();
    }

    return { response, status: response.status, data, text };
  }

  async login(emailAddress, password) {
    const csrf = await this.request("/api/auth/csrf");
    assert.equal(csrf.status, 200, `${this.label}: csrf endpoint failed`);
    assert.ok(csrf.data?.csrfToken, `${this.label}: missing csrf token`);

    const form = new URLSearchParams({
      csrfToken: csrf.data.csrfToken,
      email: emailAddress,
      password,
      callbackUrl: `${base}/dashboard`,
      json: "true",
    });

    const callback = await this.request("/api/auth/callback/credentials", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });

    assert.ok(
      [200, 302].includes(callback.status),
      `${this.label}: credential callback returned ${callback.status} ${JSON.stringify(callback.data)}`
    );

    const session = await this.request("/api/auth/session");
    assert.equal(session.status, 200, `${this.label}: session endpoint failed`);
    assert.equal(
      session.data?.user?.email,
      emailAddress,
      `${this.label}: login did not produce a session`
    );

    return session.data.user;
  }
}

function expectStatus(result, expected, label) {
  assert.equal(
    result.status,
    expected,
    `${label}: expected HTTP ${expected}, got ${result.status} ${JSON.stringify(result.data)}`
  );

  if (expected < 300 && result.data && result.data.success === false) {
    throw new Error(`${label}: API reported failure: ${result.data.message}`);
  }
}

function log(step, detail = "") {
  console.log(`PASS ${step}${detail ? ` - ${detail}` : ""}`);
}

async function main() {
  const owner = new Session("owner A");

  const registration = await owner.request("/api/organizations/register", {
    method: "POST",
    json: {
      name: "Test Owner",
      email: email.owner,
      password: passwords.owner,
      organizationName: `E2E Organization ${stamp}`,
    },
  });
  expectStatus(registration, 201, "register organization A");
  const orgA = registration.data.organization;
  assert.ok(orgA?.id);
  log("organization A registered", orgA.slug);

  const ownerUser = await owner.login(email.owner, passwords.owner);
  assert.equal(ownerUser.organizationRole, "owner");
  log("owner login", ownerUser.activeOrganizationId);

  const profile = await owner.request("/api/organizations/profile");
  expectStatus(profile, 200, "read organization profile");

  const updatedProfile = await owner.request("/api/organizations/profile", {
    method: "PUT",
    json: {
      name: `E2E Organization ${stamp}`,
      contact_email: `contact.${stamp}@example.com`,
      contact_phone: "+91 98765 43210",
      website: "https://example.com",
      address_line1: "1 Test Street",
      address_line2: "",
      city: "Hyderabad",
      state: "Telangana",
      country: "India",
      postal_code: "500081",
    },
  });
  expectStatus(updatedProfile, 200, "update organization profile as owner");
  assert.equal(updatedProfile.data.organization.city, "Hyderabad");
  assert.equal(updatedProfile.data.organization.contact_email, `contact.${stamp}@example.com`);
  log("owner updated organization profile");

  const secondRegistration = await new Session("owner B").request(
    "/api/organizations/register",
    {
      method: "POST",
      json: {
        name: "Test Owner B",
        email: email.ownerB,
        password: passwords.owner2,
        organizationName: `E2E Other Org ${stamp}`,
      },
    }
  );
  expectStatus(secondRegistration, 201, "register organization B");
  const orgB = secondRegistration.data.organization;
  log("organization B registered", orgB.slug);

  const adminCreation = await owner.request("/api/admin/admins", {
    method: "POST",
    json: {
      fullName: "Test Admin",
      email: email.admin,
      password: passwords.adminTemp,
    },
  });
  expectStatus(adminCreation, 201, "owner creates Admin account");
  const adminMembershipId = adminCreation.data.admin.membership_id;
  log("Admin account created", adminMembershipId);

  const adminList = await owner.request("/api/admin/admins");
  expectStatus(adminList, 200, "owner lists Admin accounts");
  assert.ok(
    adminList.data.admins.some(
      (admin) => admin.email === email.admin && admin.is_active
    )
  );

  const adminSession = new Session("admin");
  let adminUser = await adminSession.login(
    email.admin,
    passwords.adminTemp
  );
  assert.equal(adminUser.organizationRole, "admin");
  assert.equal(adminUser.mustChangePassword, true);

  const adminForcedRedirect = await adminSession.request("/admin/admins");
  expectStatus(adminForcedRedirect, 307, "forced Admin password redirect");
  assert.ok(
    adminForcedRedirect.response.headers
      .get("location")
      ?.endsWith("/change-password")
  );

  const changeAdminPassword = await adminSession.request(
    "/api/employee/change-password",
    {
      method: "POST",
      json: {
        currentPassword: passwords.adminTemp,
        newPassword: passwords.admin,
      },
    }
  );
  expectStatus(changeAdminPassword, 200, "change Admin password");

  const adminRelogin = new Session("admin relogin");
  adminUser = await adminRelogin.login(email.admin, passwords.admin);
  assert.equal(adminUser.organizationRole, "admin");
  assert.equal(adminUser.mustChangePassword, false);
  log("Admin forced password change completed");

  const adminProfileUpdate = await adminRelogin.request(
    "/api/organizations/profile",
    {
      method: "PUT",
      json: {
        name: `E2E Organization ${stamp}`,
        contact_email: `admin.contact.${stamp}@example.com`,
        contact_phone: "+91 98765 43210",
        website: "https://example.com",
        address_line1: "1 Test Street",
        address_line2: "",
        city: "Hyderabad",
        state: "Telangana",
        country: "India",
        postal_code: "500081",
      },
    }
  );
  expectStatus(adminProfileUpdate, 200, "Admin updates organization profile");
  assert.equal(
    adminProfileUpdate.data.organization.contact_email,
    `admin.contact.${stamp}@example.com`
  );
  log("Admin administrative access verified");

  const adminPeerManagement = await adminRelogin.request(
    "/api/admin/admins"
  );
  expectStatus(
    adminPeerManagement,
    403,
    "Admin cannot manage peer administrator accounts"
  );
  log("Owner-only Admin account management verified");

  const department = await owner.request("/api/departments", {
    method: "POST",
    json: { name: "Engineering" },
  });
  expectStatus(department, 201, "create department");
  const departmentId = department.data.department.id;
  log("department created", departmentId);

  const designation = await owner.request("/api/department-designations", {
    method: "POST",
    json: { department_id: departmentId, name: "Software Engineer" },
  });
  expectStatus(designation, 201, "create designation");
  log("designation created", designation.data.designation.id);

  const hrCreation = await adminRelogin.request(
    "/api/admin/hr-users/create",
    {
    method: "POST",
    json: {
      fullName: "Test HR",
      email: email.hr,
      password: passwords.hrTemp,
      phone: "9876543210",
      designation: "HR Executive",
      salary: "50000",
      joiningDate: "2026-01-15",
    },
  });
  expectStatus(hrCreation, 201, "create HR account");
  log("HR account created", hrCreation.data.user.email);

  const hrList = await owner.request("/api/admin/hr-users");
  expectStatus(hrList, 200, "list HR accounts");
  const hrRecord = hrList.data.users.find((user) => user.email === email.hr);
  assert.ok(hrRecord, "new HR should be listed");
  log("HR membership listed", hrRecord.membership_id);

  const setPermissions = await owner.request("/api/admin/hr-users", {
    method: "PUT",
    json: {
      membershipId: hrRecord.membership_id,
      permissions: {
        view_employees: true,
        create_employees: true,
        edit_employees: true,
        delete_employees: true,
        manage_employee_documents: true,
        manage_employee_permissions: true,
        manage_leave_requests: true,
      },
    },
  });
  expectStatus(setPermissions, 200, "set HR permissions");
  log("HR permissions configured");

  const hr = new Session("HR");
  let hrUser = await hr.login(email.hr, passwords.hrTemp);
  assert.equal(hrUser.organizationRole, "hr");
  assert.equal(hrUser.mustChangePassword, true);

  const forcedRedirect = await hr.request("/dashboard");
  expectStatus(forcedRedirect, 307, "forced password redirect");
  assert.ok(
    forcedRedirect.response.headers.get("location")?.endsWith("/change-password"),
    "temporary password must redirect to /change-password"
  );
  log("HR forced password change enforced");

  const changeHrPassword = await hr.request("/api/employee/change-password", {
    method: "POST",
    json: {
      currentPassword: passwords.hrTemp,
      newPassword: passwords.hr,
    },
  });
  expectStatus(changeHrPassword, 200, "change HR password");
  log("HR password changed");

  const hr2 = new Session("HR relogin");
  hrUser = await hr2.login(email.hr, passwords.hr);
  assert.equal(hrUser.mustChangePassword, false);
  log("HR login with permanent password");

  const employeeCreation = await hr2.request("/api/employees", {
    method: "POST",
    json: {
      name: "Test Employee",
      email: email.employee,
      phone: "9123456780",
      department: "Engineering",
      designation: "Software Engineer",
      salary: "65000",
      joining_date: "2026-02-01",
    },
  });
  expectStatus(employeeCreation, 201, "HR creates employee");
  const employee = employeeCreation.data.employee;
  const employeeTempPassword = employeeCreation.data.temporaryPassword;
  assert.ok(employee.id);
  assert.ok(employeeTempPassword);
  assert.match(
    employee.employee_code,
    /^employee_\d+$/,
    "new organizations must receive neutral employee codes"
  );
  assert.equal(
    Number(employee.assigned_hr_membership_id),
    Number(hrRecord.membership_id),
    "employee should be assigned to creating HR membership"
  );
  log("employee created and assigned to HR", employee.id);

  const employeeSession = new Session("employee");
  let employeeUser = await employeeSession.login(
    email.employee,
    employeeTempPassword
  );
  assert.equal(employeeUser.organizationRole, "employee");
  assert.equal(employeeUser.mustChangePassword, true);

  const employeeForcedRedirect = await employeeSession.request("/employee");
  expectStatus(employeeForcedRedirect, 307, "forced employee password redirect");
  assert.ok(
    employeeForcedRedirect.response.headers.get("location")?.endsWith("/change-password")
  );

  const changeEmployeePassword = await employeeSession.request(
    "/api/employee/change-password",
    {
      method: "POST",
      json: {
        currentPassword: employeeTempPassword,
        newPassword: passwords.employee,
      },
    }
  );
  expectStatus(changeEmployeePassword, 200, "change employee password");
  log("employee forced password change enforced and completed");

  const employeeRelogin = new Session("employee relogin");
  employeeUser = await employeeRelogin.login(
    email.employee,
    passwords.employee
  );
  assert.equal(employeeUser.mustChangePassword, false);

  const employeeProfile = await employeeRelogin.request(
    "/api/employee/profile"
  );
  expectStatus(employeeProfile, 200, "employee reads own profile");
  assert.equal(employeeProfile.data.employee.id, employee.id);
  assert.equal(employeeProfile.data.permissions.apply_leave, true);
  log("employee profile scoped correctly");

  const leaveRequest = await employeeRelogin.request(
    "/api/employee/leave",
    {
      method: "POST",
      json: {
        leave_type: "Annual",
        start_date: "2026-03-02",
        end_date: "2026-03-04",
        reason: "Family trip",
      },
    }
  );
  expectStatus(leaveRequest, 201, "employee submits leave");
  const employeeLeaveId = leaveRequest.data.leaveRequest.id;
  log("employee leave submitted", employeeLeaveId);

  const hrLeaveList = await hr2.request("/api/leave-requests");
  expectStatus(hrLeaveList, 200, "HR lists assigned leave");
  assert.ok(
    hrLeaveList.data.leaveRequests.some(
      (request) => request.id === employeeLeaveId
    ),
    "assigned HR should see employee leave"
  );

  const approveLeave = await hr2.request("/api/leave-requests", {
    method: "PUT",
    json: {
      id: employeeLeaveId,
      status: "Approved",
      reviewer_comment: "Approved by assigned HR",
    },
  });
  expectStatus(approveLeave, 200, "HR approves leave");
  assert.equal(approveLeave.data.leaveRequest.status, "Approved");
  assert.equal(
    Number(approveLeave.data.leaveRequest.reviewed_by_membership_id),
    Number(hrRecord.membership_id)
  );
  log("HR approval recorded with membership reviewer");

  const ownerLeaveView = await owner.request("/api/leave-requests");
  expectStatus(ownerLeaveView, 200, "owner sees all leave requests");
  const ownerLeaveRecord = ownerLeaveView.data.leaveRequests.find(
    (request) => request.id === employeeLeaveId
  );
  assert.ok(ownerLeaveRecord, "owner should see employee leave");
  assert.equal(ownerLeaveRecord.status, "Approved");
  assert.ok(ownerLeaveRecord.reviewed_by_name);
  log("owner visibility of approved leave verified");

  const hrOwnLeave = await hr2.request("/api/hr/leave", {
    method: "POST",
    json: {
      leave_type: "Sick",
      start_date: "2026-04-06",
      end_date: "2026-04-07",
      reason: "Medical appointment",
    },
  });
  expectStatus(hrOwnLeave, 201, "HR submits own leave");
  const hrLeaveId = hrOwnLeave.data.leaveRequest.id;

  const adminHrLeaveList = await owner.request(
    "/api/admin/hr-leave-requests"
  );
  expectStatus(adminHrLeaveList, 200, "owner lists HR leave");
  const hrLeaveRecord = adminHrLeaveList.data.leaveRequests.find(
    (request) => request.id === hrLeaveId
  );
  assert.ok(hrLeaveRecord, "owner should see HR leave");
  assert.equal(
    Number(hrLeaveRecord.hr_membership_id),
    Number(hrRecord.membership_id)
  );
  assert.equal(hrLeaveRecord.hr_name, "Test HR");
  log("HR leave visible to admin with membership attribution");

  const approveHrLeave = await owner.request(
    "/api/admin/hr-leave-requests",
    {
      method: "PUT",
      json: {
        id: hrLeaveId,
        status: "Approved",
        reviewer_comment: "Approved by owner",
      },
    }
  );
  expectStatus(approveHrLeave, 200, "owner approves HR leave");
  assert.equal(approveHrLeave.data.leaveRequest.status, "Approved");
  assert.ok(approveHrLeave.data.leaveRequest.reviewed_by_membership_id);
  log("HR leave reviewed with membership reviewer");

  const formData = new FormData();
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
  ]);
  formData.append(
    "documents",
    new Blob([pngBytes], { type: "image/png" }),
    "id-card.png"
  );

  const upload = await hr2.request(
    `/api/employees/${employee.id}/documents`,
    {
      method: "POST",
      body: formData,
    }
  );
  expectStatus(upload, 200, "HR uploads employee document");
  const documentId = upload.data.documents[0].id;
  log("employee document uploaded", documentId);

  const documentList = await hr2.request(
    `/api/employees/${employee.id}/documents`
  );
  expectStatus(documentList, 200, "HR lists employee documents");
  assert.ok(documentList.data.documents.some((doc) => doc.id === documentId));

  const employeeDocumentList = await employeeRelogin.request(
    `/api/employees/${employee.id}/documents`
  );
  expectStatus(employeeDocumentList, 200, "employee lists own documents");
  assert.ok(
    employeeDocumentList.data.documents.some((doc) => doc.id === documentId)
  );
  log("document visibility verified");

  const employeeDocFetch = await employeeRelogin.raw(
    `/api/employees/${employee.id}/documents/${documentId}`
  );
  assert.equal(employeeDocFetch.status, 200);
  assert.equal(employeeDocFetch.headers.get("content-type"), "image/png");
  log("document download verified");

  const ownerEmployeePermissions = await owner.request(
    `/api/employees/${employee.id}/permissions`
  );
  expectStatus(
    ownerEmployeePermissions,
    200,
    "owner reads employee permissions in org A"
  );

  const ownerB = new Session("owner B");
  await ownerB.login(email.ownerB, passwords.owner2);
  const crossOrgEmployee = await ownerB.request(
    `/api/employees/${employee.id}/permissions`
  );
  expectStatus(crossOrgEmployee, 404, "cross-org employee access denied");
  log("cross-organization employee isolation verified");

  const crossOrgDocument = await ownerB.request(
    `/api/employees/${employee.id}/documents/${documentId}`
  );
  expectStatus(crossOrgDocument, 404, "cross-org document access denied");
  log("cross-organization document isolation verified");

  // Add owner A as an HR membership in organization B by using the
  // existing global identity path. This verifies multi-workspace access.
  const ownerBEmailSession = new Session("owner B admin action");
  await ownerBEmailSession.login(email.ownerB, passwords.owner2);
  const addOwnerAToB = await ownerBEmailSession.request(
    "/api/admin/hr-users/create",
    {
      method: "POST",
      json: {
        fullName: "Test Owner",
        email: email.owner,
        password: "unusedPassword!2026",
        phone: "9000000000",
        designation: "HR Partner",
        salary: "40000",
        joiningDate: "2026-05-01",
      },
    }
  );
  expectStatus(addOwnerAToB, 201, "owner A receives HR membership in org B");

  const memberships = await owner.request("/api/organizations");
  expectStatus(memberships, 200, "list owner A workspaces");
  assert.ok(
    memberships.data.organizations.length >= 2,
    "owner A should have memberships in two organizations"
  );

  const switchOrg = await owner.request("/api/organizations/switch", {
    method: "POST",
    json: { organizationId: orgB.id },
  });
  expectStatus(switchOrg, 200, "switch active organization");
  log("organization switch preference saved");

  const switchedLogin = new Session("owner A switched");
  const switchedUser = await switchedLogin.login(email.owner, passwords.owner);
  assert.equal(switchedUser.organizationRole, "hr");
  assert.equal(String(switchedUser.activeOrganizationId), String(orgB.id));
  log("switch persisted across login with role change");

  const switchedOrgList = await switchedLogin.request("/api/organizations");
  expectStatus(switchedOrgList, 200, "switched user lists organizations");
  const current = switchedOrgList.data.organizations.find(
    (organization) => organization.isCurrent
  );
  assert.equal(String(current.organizationId), String(orgB.id));

  const deactivateAdmin = await owner.request("/api/admin/admins", {
    method: "PATCH",
    json: {
      membershipId: adminMembershipId,
      isActive: false,
    },
  });
  expectStatus(deactivateAdmin, 200, "owner deactivates Admin account");
  assert.equal(deactivateAdmin.data.membership.is_active, false);

  const deactivatedAdminAccess = await adminRelogin.request(
    "/api/organizations/profile"
  );
  expectStatus(
    deactivatedAdminAccess,
    403,
    "deactivated Admin loses organization access"
  );
  log("Admin deactivation enforced");

  console.log("\nAll E2E checks passed.");
}

main().catch((error) => {
  console.error("\nE2E FAILURE");
  console.error(error);
  process.exitCode = 1;
});
