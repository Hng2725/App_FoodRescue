import { useEffect, type ReactNode } from "react";

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  useEffect(() => {
    document.title = title === "FoodRescue Campus" ? title : title + " | FoodRescue Campus";
  }, [title]);

  return (
    <header className="page-heading">
      <h1>{title}</h1>
      {children}
    </header>
  );
}
