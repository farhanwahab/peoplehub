
import Link from "next/link";

const features = [
  {
    number: "01",
    title: "Employee Management",
    description:
      "Manage employee records, profiles, departments and designations from one organised workspace.",
    icon: "👥",
  },
  {
    number: "02",
    title: "Leave Management",
    description:
      "Simplify leave applications, approvals and tracking with a clear, centralised process.",
    icon: "📅",
  },
  {
    number: "03",
    title: "Role-Based Access",
    description:
      "Give Owners, Admins, HR teams and employees the right access to the right information.",
    icon: "🔐",
  },
  {
    number: "04",
    title: "Multiple Workspaces",
    description:
      "Manage different organisations independently with separate workspaces and data.",
    icon: "🏢",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden bg-white text-slate-900">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/95 backdrop-blur">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-xl font-bold text-white">
              P
            </div>
            <span className="text-xl font-bold tracking-tight">
              People<span className="text-blue-600">Hub</span>
            </span>
          </Link>

          <div className="hidden items-center gap-9 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="transition hover:text-blue-600">
              Features
            </a>
            <a href="#about" className="transition hover:text-blue-600">
              About
            </a>
            <a href="#contact" className="transition hover:text-blue-600">
              Contact
            </a>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/signin"
              className="hidden rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
            >
              Get Started
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative isolate">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-blue-50 via-white to-indigo-50" />
<div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-24">          <div>
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-medium text-blue-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              A smarter way to manage your people
            </div>

<h1 className="max-w-none text-5xl font-extrabold leading-[1.12] tracking-tight text-slate-950 sm:text-6xl lg:text-6xl">              Your people.
              <span className="block text-blue-600">Your workspace.</span>
              <span className="block">One platform.</span>
            </h1>

            <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600">
              Bring your employee management, HR operations and organisation
              workflows together. Give every team a workspace that works for
              them.
            </p>

            <div className="mt-9 flex flex-col gap-4 sm:flex-row">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-7 py-4 text-base font-semibold text-white shadow-xl shadow-blue-600/20 transition hover:-translate-y-0.5 hover:bg-blue-700"
              >
                Create Your Workspace <span className="ml-2">→</span>
              </Link>
              <Link
                href="/signin"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-7 py-4 text-base font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-600"
              >
                Sign in to PeopleHub
              </Link>
            </div>

            <p className="mt-6 text-sm text-slate-500">
              Built to bring people, teams and work together.
            </p>
          </div>

          {/* Dashboard preview */}
          <div className="relative mx-auto w-full max-w-xl">
            <div className="absolute -inset-5 rounded-[2rem] bg-blue-200/40 blur-3xl" />
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-blue-900/10">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                <div>
                  <p className="font-bold text-slate-900">PeopleHub</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Organisation overview
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
  Product preview
</span>
              </div>

              <div className="p-6">
                <div className="mb-6">
<p className="text-sm text-slate-500">Illustrative dashboard preview</p>                  <h2 className="mt-1 text-2xl font-bold text-slate-900">
                    Your people, at a glance.
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {[
                    ["Employees", "128", "👥"],
                    ["Departments", "08", "🏢"],
                    ["On Leave", "06", "📅"],
                    ["HR Members", "04", "🧑‍💼"],
                  ].map(([label, value, icon]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-4"
                    >
                      <span className="text-xl">{icon}</span>
                      <p className="mt-3 text-2xl font-bold text-slate-900">
                        {value}
                      </p>
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {label}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 rounded-xl border border-slate-100 p-5">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-800">
                      Workspace activity
                    </p>
                    <span className="text-xs text-blue-600">Overview</span>
                  </div>
                  <div className="mt-5 flex h-24 items-end gap-3">
                    {[45, 70, 55, 85, 62, 95, 75, 100, 68, 88, 72, 92].map(
                      (height, index) => (
                        <div
                          key={index}
                          className="flex-1 rounded-t-md bg-blue-500/80"
                          style={{ height: `${height}%` }}
                        />
                      )
                    )}
                  </div>
                  <div className="mt-3 flex justify-between text-[10px] text-slate-400">
                    <span>Week 1</span>
                    <span>Week 2</span>
                    <span>Week 3</span>
                    <span>Week 4</span>
                  </div>
                </div>
              </div>
              <div className="border-t border-slate-100 bg-slate-50 px-6 py-4 text-center text-xs text-slate-500">
                A unified view of your organisation
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-24 py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
              Everything in one place
            </p>
            <h2 className="mt-4 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
              HR management, made simpler.
            </h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">
              The essential tools your organisation needs to manage people and
              everyday HR operations.
            </p>
          </div>

          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <article
                key={feature.number}
                className="rounded-2xl border border-slate-200 bg-white p-7 transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-900/5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-3xl">{feature.icon}</span>
                  <span className="text-xs font-bold tracking-widest text-slate-300">
                    {feature.number}
                  </span>
                </div>
                <h3 className="mt-7 text-xl font-bold text-slate-900">
                  {feature.title}
                </h3>
                <p className="mt-3 text-sm leading-7 text-slate-600">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-24 bg-slate-950 py-24 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-blue-400">
              Designed for organisations
            </p>
            <h2 className="mt-5 text-4xl font-bold leading-tight sm:text-5xl">
              Different teams.
              <span className="block text-blue-400">
                Independent workspaces.
              </span>
            </h2>
          </div>
          <div>
            <p className="text-lg leading-8 text-slate-300">
              Whether you manage one organisation or work across several,
              PeopleHub helps keep your people and operations organised.
              Each organisation has its own workspace, membership and access
              permissions.
            </p>
            <Link
              href="/signup"
              className="mt-8 inline-flex items-center font-semibold text-blue-400 transition hover:text-blue-300"
            >
              Start your workspace <span className="ml-2">→</span>
            </Link>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section id="contact" className="scroll-mt-24 px-6 py-24">
        <div className="mx-auto max-w-5xl rounded-3xl bg-blue-600 px-7 py-16 text-center text-white shadow-2xl shadow-blue-600/20 sm:px-14">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Ready to bring your team together?
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-blue-100">
            Create your organisation workspace and make people management
            simpler.
          </p>
          <Link
            href="/signup"
            className="mt-9 inline-flex rounded-xl bg-white px-8 py-4 font-bold text-blue-700 transition hover:bg-blue-50"
          >
            Create Your Workspace
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-6 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <Link href="/" className="text-lg font-bold">
            People<span className="text-blue-600">Hub</span>
          </Link>
          <p className="text-sm text-slate-500">
© 2026 PeopleHub. All rights reserved.          </p>
          <div className="flex gap-6 text-sm font-medium text-slate-600">
            <Link href="/signin" className="hover:text-blue-600">
              Sign in
            </Link>
            <Link href="/signup" className="hover:text-blue-600">
              Get started
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
