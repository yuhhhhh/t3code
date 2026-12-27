import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/wrapped")({
  beforeLoad: () => {
    throw redirect({ to: "/", search: { section: "monitor" }, replace: true });
  },
});
