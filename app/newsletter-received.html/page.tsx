import { Intro } from "../ui";
export const metadata = { title: "Thanks for signing up | Off Route Presents" };
export default function Receipt() {
  return (
    <main id="main">
      <Intro title="Thanks for signing up">
        You’re on the list for Off Route updates. <a href="/">Back to home</a>
      </Intro>
    </main>
  );
}
