import type { ReactNode } from "react";

export function Shelf({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <div className="relative min-h-[300px] flex items-end justify-center flex-wrap gap-4 sm:gap-5 px-6 sm:px-8 pb-2">
        {children}
      </div>
      <div className="relative h-5 shelf-plank mx-2" />
    </div>
  );
}
