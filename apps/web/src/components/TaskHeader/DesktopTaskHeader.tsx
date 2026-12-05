import type { ReactNode } from "react";
import { PageHeader } from "@/components/Layout/PageHeader";

/** Page header for task views (project, all tasks) on wide screens. */
export function DesktopTaskHeader({
  title,
  count,
  icon,
  actions,
}: {
  title: ReactNode;
  count: string;
  icon?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <PageHeader title={title} meta={count} icon={icon} actions={actions} />
  );
}
