import { redirect } from "next/navigation";

export default function WelcomeIndex() {
  redirect("/welcome/name");
}
