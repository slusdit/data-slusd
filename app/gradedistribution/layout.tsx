import { auth } from "@/auth";
import UnauthorizedButton from "../components/UnauthorizedButton";
import AccessDenied from "../components/AccessDenied";
import { userIsClassroomScoped } from "@/lib/dataScope";

export const metadata = { title: "Grade Distribution" };

export default async function GradedistributionLayout({
    children,

  }: Readonly<{
      children: React.ReactNode;

  }>) {
    const session = await auth()
    const userRoles = session?.user?.roles

    // The page shows whole-school grades, so a classroom-level user is refused whatever roles they hold
    if (userIsClassroomScoped(session?.user) || !userRoles?.some(role => ["GRADEDISTRIBUTION", "SUPERADMIN", "PRINCIPAL"].includes(role))) {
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
  