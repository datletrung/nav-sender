import Image from "next/image";
import Link from "next/link";

export function Brand() {
  return (
    <Link className="inline-flex shrink-0 items-center" href="/" aria-label="Nav Sender home">
      <Image
        className="block h-auto w-44"
        src="/nav-sender-logo.svg"
        alt=""
        width={220}
        height={56}
        priority
      />
    </Link>
  );
}
