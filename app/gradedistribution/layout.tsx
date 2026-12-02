import { auth } from "@/auth";
import UnauthorizedButton from "../components/UnauthorizedButton";
import AccessDenied from "../components/AccessDenied";
import { userIsClassroomScoped } from "@/lib/dataScope";
import { userCanOpenPage } from "@/lib/pageAccess";

export const metadata = { title: "Grade Distribution" };

export default async function GradedistributionLayout({
    children,

  }: Readonly<{
      children: React.ReactNode;

  }>) {
    const session = await auth()
    // Roles set on the admin Page access tab (default: GRADEDISTRIBUTION, PRINCIPAL); admins always may.
    // The page shows whole-school grades, so a classroom-level user is refused whatever roles they hold
    if (userIsClassroomScoped(session?.user) || !userCanOpenPage(session?.user, "gradedistribution")) {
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
  