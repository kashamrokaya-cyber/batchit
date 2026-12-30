import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
    title: "Batchit — Your Neighborhood Board",
    description:
        "Share what you're making with the people nearby. Post updates, connect with mutual friends, chat with voice messages, and call in real time.",
    alternates: {
        canonical: "/",
    },
};

const FEATURES = [
    {
        title: "Share posts & short videos",
        description:
            "Post updates, photos, or videos under 2 minutes with full control over public and private visibility.",
    },
    {
        title: "Connect with mutual friends",
        description:
            "Send and accept friend requests, browse neighbors' profiles, and keep your circle updated.",
    },
    {
        title: "Real conversations & alerts",
        description:
            "Like posts, reply in nested comment threads with Creator badges, and get notified on every update.",
    },
];

export default function HomePage() {
    return (
        <div className="min-h-screen bg-[#fbf6f3] text-[#2b201c]">
            {/* Header */}
            <header className="sticky top-0 z-40 border-b border-[#f0e3dc] bg-white/95 backdrop-blur-sm">
                <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-5 sm:px-7">
                    <Link href="/" className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8f2d14] text-white shadow-sm">
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                <circle cx="12" cy="7.5" r="2.6" />
                                <circle cx="7.5" cy="14.5" r="2.6" />
                                <circle cx="16.5" cy="14.5" r="2.6" />
                            </svg>
                        </div>
                        <span className="font-serif text-[23px] font-semibold tracking-tight">
                            Batchit
                        </span>
                    </Link>

                    <div className="flex items-center gap-3">
                        <Link
                            href="/login"
                            className="rounded-full px-4 py-2 text-[13px] font-semibold text-[#4f3d37] transition-colors hover:bg-[#faf2ee]"
                        >
                            Sign in
                        </Link>
                        <Link
                            href="/register"
                            className="rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410]"
                        >
                            Get started
                        </Link>
                    </div>
                </div>
            </header>

            {/* Hero */}
            <main className="mx-auto max-w-[1200px] px-5 py-14 sm:px-7 sm:py-20">
                <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-14">
                    <div>
                        <span className="inline-flex rounded-full bg-[#f8ebe6] px-3.5 py-1 text-xs font-semibold text-[#8f2d14]">
                            Your neighborhood board
                        </span>
                        <h1 className="mt-4 font-serif text-[42px] font-semibold leading-[1.1] tracking-tight sm:text-[52px]">
                            Share what you&apos;re making with the people nearby.
                        </h1>
                        <p className="mt-5 max-w-[520px] text-[16px] leading-relaxed text-[#7b665e]">
                            Batchit is a calm, friendly space to post updates, connect
                            with mutual friends, and stay in the loop with your
                            neighborhood.
                        </p>

                        <div className="mt-8 flex flex-wrap items-center gap-3">
                            <Link
                                href="/register"
                                className="rounded-full bg-[#8f2d14] px-7 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#762410]"
                            >
                                Create your account
                            </Link>
                            <Link
                                href="/login"
                                className="rounded-full border border-[#e3d2c8] bg-white px-7 py-3 text-[14px] font-semibold text-[#2b201c] transition-colors hover:bg-[#faf2ee]"
                            >
                                Sign in
                            </Link>
                        </div>
                    </div>

                    <div className="overflow-hidden rounded-3xl border border-[#efe2db] bg-white p-2.5 shadow-[0_12px_36px_rgba(48,29,21,0.08)]">
                        <img
                            src="/ceramics-studio.jpg"
                            alt="Handmade stoneware bowls on a sunlit wooden studio table"
                            className="h-[340px] w-full rounded-2xl object-cover sm:h-[400px]"
                        />
                    </div>
                </section>

                {/* Features */}
                <section className="mt-20 grid grid-cols-1 gap-5 md:grid-cols-3">
                    {FEATURES.map((feature) => (
                        <div
                            key={feature.title}
                            className="rounded-2xl border border-[#efe2db] bg-white p-6 shadow-[0_2px_12px_rgba(48,29,21,0.03)]"
                        >
                            <h2 className="font-serif text-[21px] font-semibold leading-snug">
                                {feature.title}
                            </h2>
                            <p className="mt-2 text-sm leading-relaxed text-[#7b665e]">
                                {feature.description}
                            </p>
                        </div>
                    ))}
                </section>
            </main>

            {/* Footer */}
            <footer className="border-t border-[#f0e3dc] bg-white py-6">
                <div className="mx-auto flex max-w-[1200px] items-center justify-between px-5 text-xs text-[#7b665e] sm:px-7">
                    <span>Batchit — Neighborhood community</span>
                    <div className="flex items-center gap-4">
                        <Link href="/login" className="hover:text-[#8f2d14]">
                            Sign in
                        </Link>
                        <Link href="/register" className="hover:text-[#8f2d14]">
                            Register
                        </Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}
