import { AcademicCategories } from "./categories";
import { GettingStarted } from "./getting-started";
import { WelcomeActions } from "./welcome";
export function Dashboard({ displayName }: { displayName: string | null }) {
  return (
    <div className="dashboard-sections">
      <WelcomeActions displayName={displayName} />
      <AcademicCategories />
      <GettingStarted />
    </div>
  );
}
