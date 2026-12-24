import { addDays, format } from "date-fns";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { TaskSortControl } from "@/components/TaskSorting/TaskSortControl";
import { PageHeader } from "@/components/Layout/PageHeader";
import { DateStepper } from "@/components/Layout/DateStepper";
import { useCurrentDate } from "./hooks";

/** Timeline page header: week range, sort and date navigation. */
export const NavPanel = ({
  previousDate,
  nextDate,
  selectedDate,
  selectedProjectId,
}: {
  previousDate: Date;
  nextDate: Date;
  selectedDate: Date;
  selectedProjectId: string;
}) => {
  const spaceId = Route.useParams().spaceId;
  const today = useCurrentDate();
  const lastDate = addDays(selectedDate, 6);

  return (
    <PageHeader
      data-task-sort-view="timeline"
      title="Timeline"
      meta={`${format(selectedDate, "MMM d")} – ${format(lastDate, "MMM d")}`}
      actions={
        <>
          <TaskSortControl viewKey="timeline" />
          <DateStepper
            view="timeline"
            projectId={selectedProjectId}
            spaceId={spaceId}
            selectedDate={selectedDate}
            previousDate={previousDate}
            nextDate={nextDate}
            today={today}
          />
        </>
      }
    />
  );
};
