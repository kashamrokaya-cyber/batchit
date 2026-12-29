
'use client'

import Link from "next/link"
import { useRouter } from "next/navigation";
import { useState } from "react"
import { toast } from "react-toastify";

const page = () => {

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("")
    const router = useRouter()
    // console.log(email, password)
    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        try {

            const res = await fetch("/api/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email,
                    password
                })

            })

            const data = await res.json()
            
            if (data.status === 200) {
                toast.success(data.message);
                setEmail("");
                setPassword("");

                // Redirect can be added here
                 router.push('./dashboard')

            } else {
                toast.warning(data.Wmessage);
                toast.error(data.Emessage);
            }
        } catch (error) {
            console.log("something went wrong", error)
        }
        //    if (res.ok) {
        //     toast.success(data.message);

        //     setEmail("");
        //     setPassword("");

        //     // Redirect can be added here
        //     // router.push("/dashboard");

        //   } else {
        //     toast.error(data.message);
        //   }


    };



    return (

        <div className="max-w-lg mx-auto  bg-white dark:bg-gray-800 rounded-lg shadow-md px-8 py-10 flex flex-col items-center">
            <h1 className="text-xl font-bold text-center text-gray-700 dark:text-gray-200 mb-8">Welcome to My Company</h1>
            <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4">


                <div className="flex items-start flex-col justify-start">
                    <label htmlFor="email" className="text-sm text-gray-700 dark:text-gray-200 mr-2">Email:</label>
                    <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" id="email" name="email" className="w-full px-3 dark:text-gray-200 dark:bg-gray-900 py-2 rounded-md border border-gray-300 dark:border-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                </div>
                <div className="flex items-start flex-col justify-start">
                    <label htmlFor="password" className="text-sm text-gray-700 dark:text-gray-200 mr-2">Password:</label>
                    <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" id="password" name="password" className="w-full px-3 dark:text-gray-200 dark:bg-gray-900 py-2 rounded-md border border-gray-300 dark:border-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                </div>

                <button type="submit" className="bg-blue-500 hover:bg-blue-600 text-white font-medium py-2 px-4 rounded-md shadow-sm">Login</button>
            </form>
            <div className="mt-4 text-center">
                <span className="text-sm text-gray-500 dark:text-gray-300">Don't  have an account? </span>
                <Link href="/register" className="text-blue-500 hover:text-blue-600">Register</Link>
            </div>
        </div>
    )
}


export default page
