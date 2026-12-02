import { auth } from "@/auth";
import UnauthorizedButton from "../components/UnauthorizedButton";
import AccessDenied from "../components/AccessDenied";
import { userCanOpenPage } from "@/lib/pageAccess";

export const metadata = { title: "Interventions" };

export default async function InterventionsLayout({
    children,

  }: Readonly<{
      children: React.ReactNode;

  }>) {
    const session = await auth()
    // Roles set on the admin Page access tab (default: INTERVENTIONS); admins always may
    if (!userCanOpenPage(session?.user, "interventions")) {
      return <AccessDenied />;
    }

  
    return (
        <div>
            {session ? children :
                  <UnauthorizedButton
                    home
                  />
                }
        </div>
    );
  }
  