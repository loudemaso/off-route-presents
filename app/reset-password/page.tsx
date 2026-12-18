import { Account } from "../identity";
export const metadata = {
  robots: { index: false, follow: false },
  title: "Reset password | Off Route Presents",
};
export default function Page() {
  return <Account reset />;
}
