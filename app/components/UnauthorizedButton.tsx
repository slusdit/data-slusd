import Link from "next/link"
import LoginButton from "./LoginButton"
import { Button } from "@/components/ui/button"
import { AlertTriangle, Home, XOctagon } from "lucide-react"
import { SignIn } from "./GoogleSignIn"
import Image from "next/image"

type Role = {
  adminRoles: string[]
  authorizedRoles: string[]
}

const UnauthorizedButton = ({
  signIn,
  home,
  role,
}: {
  signIn?: boolean,
  home?: boolean,
  role?: Role,

}) => {

  return (
    <div className="flex">
      {home &&
        <div className="m-auto mt-16 flex w-full max-w-md flex-col items-center rounded-xl border border-border/70 bg-card px-8 py-10 text-center shadow-card">
          <Image src="/logos/slusd-logo.png" alt="" width={160} height={160} loading="eager" />
          <h1 className="mt-6 text-2xl font-bold tracking-tight">Welcome to SLUSD Data</h1>
          <p className="mb-6 mt-1 text-muted-foreground">Sign in with your @slusd.us account.</p>
          <LoginButton user={null} />
        </div>
      }
      {signIn &&
        <div className="m-auto mt-10 self-center rounded-lg bg-danger-200 hover:bg-danger-100 text-white">
         <SignIn />
        </div>
      }
      {role &&
        <div
          className="m-auto mt-10 self-center rounded-lg"
        >
          <div className='flex h-10 text-xl justify-between w-56'>
            <AlertTriangle color="hsl(var(--warning))" />
            <p className="font-bold">Unauthorized!</p>
            <AlertTriangle color="hsl(var(--warning))" />
          </div>
          <p>Must be have role: {role.authorizedRoles.filter(e => !role.adminRoles.includes(e)).join(', ')}</p>
          <Button asChild variant="link" className="font-bold">
            <Link href={'/'}>
              Home
            </Link>
          </Button>
        </div>
      }
    </div>
  )
}

export default UnauthorizedButton