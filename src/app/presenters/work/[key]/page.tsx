import { redirect } from "next/navigation";

/** Old links to one presenter's slides or poster open it in the reader on the Presenters page. */
export default async function WorkItemPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  redirect(/^(oral|poster)-[0-9a-f-]{36}$/i.test(key) ? `/presenters?read=${key}` : "/presenters");
}
