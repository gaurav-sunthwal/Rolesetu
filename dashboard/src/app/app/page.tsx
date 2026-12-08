import { ActivityHeatmap } from '@/features/overview/components/activity-heatmap';
import { CommandInput } from '@/features/overview/components/command-input';
import {
  DoTodayList,
  OverviewGreeting,
  PANEL,
  PipelineFunnel,
  RecentApplications,
  SetupProgress,
  StatStrip,
} from '@/features/overview/components/overview-live';

// Gated by client-side auth (see AuthGuard), so this page cannot be an instant navigation.
export const instant = false;

export default function OverviewPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] min-w-0 flex-col gap-8">
      <SetupProgress />

      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <OverviewGreeting />
        <CommandInput className="w-full md:max-w-md" />
      </header>

      <StatStrip />

      <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <DoTodayList className="xl:col-span-7" />
        <PipelineFunnel className="xl:col-span-5" />
        <ActivityHeatmap weeks={16} className={`${PANEL} xl:col-span-7`} />
        <RecentApplications className="xl:col-span-5" />
      </div>
    </div>
  );
}
