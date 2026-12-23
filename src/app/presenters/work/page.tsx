import { redirect } from "next/navigation";

/** Slides and posters now live on the Presenters page itself. */
export default function WorkPage() {
  redirect("/presenters#everyone");
}
