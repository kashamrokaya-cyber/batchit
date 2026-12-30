import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "Create Account",
    description:
        "Join Batchit to share updates, connect with mutual friends, send voice messages, and call in real time.",
    alternates: { canonical: "/register" },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
    return children;
}
