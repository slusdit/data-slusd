import { auth } from "@/auth";
import UnauthorizedButton from "../components/UnauthorizedButton";
import AccessDenied from "../components/AccessDenied";
import { userCanOpenPage } from "@/lib/pageAccess";

export default async function AssessmentLayout({
    children,

  }: Readonly<{
      children: React.ReactNode;
      
  }>) {
    const session = await auth()
    // Roles set on the admin Page access tab (default: ASSESSMENT); admins always may
    if (!userCanOpenPage(session?.user, "assessment")) {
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
  