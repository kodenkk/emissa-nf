import Image from "next/image";

/** The full NotaPF artwork has a 32:7 aspect ratio. */
export function NotaPFWordmark({ width = 120 }: { width?: number }) {
  return (
    <Image
      src="/brand/notapf/notapf-azul.svg"
      alt="NotaPF"
      width={width}
      height={Math.round(width * 7 / 32)}
      loading="eager"
      unoptimized
    />
  );
}

export function NotaPFLogo({ size, alt = "" }: { size: number; alt?: string }) {
  return (
    <Image
      src={size < 40 ? "/brand/notapf/simbolo-compacto-azul.svg" : "/brand/notapf/simbolo-azul.svg"}
      alt={alt}
      width={size}
      height={size}
      loading="eager"
      unoptimized
    />
  );
}
