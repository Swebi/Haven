import type { IconProps } from '@phosphor-icons/react';

/**
 * Shell for the hand-drawn gaps in Phosphor: 24px viewBox, 1.5 stroke, round caps and joins,
 * the same as Phosphor's regular weight. Accepts the same props the Phosphor icons do.
 */
export function CustomIcon({
  size = 24,
  color = 'currentColor',
  children,
  weight: _weight,
  mirrored: _mirrored,
  alt: _alt,
  ...rest
}: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}
