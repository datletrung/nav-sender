import Image from "next/image";
import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Nav Sender home">
      <Image
        className="brand-logo"
        src="/nav-sender-logo.svg"
        alt=""
        width={220}
        height={56}
        priority
      />
    </Link>
  );
}
