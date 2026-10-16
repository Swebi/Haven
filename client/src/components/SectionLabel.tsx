import type { ReactNode } from 'react';

/** Numbered section heading: "01  summary". */
export function SectionLabel({
  index,
  id,
  children,
  aside,
}: {
  index: string;
  id: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="border-hairline flex items-baseline justify-between gap-4 border-b pb-3">
      <h2 id={id} className="label-mono flex gap-4">
        <span className="text-foreground">{index}</span>
        <span>{children}</span>
      </h2>
      {aside}
    </div>
  );
}
