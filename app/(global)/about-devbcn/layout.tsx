import { edition2027FontClasses } from "../../2027/fonts";

export default function AboutDevbcnLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={`edition-2027 about-devbcn ${edition2027FontClasses}`}>{children}</div>;
}
