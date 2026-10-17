import type { IconProps } from '@phosphor-icons/react';
import { CustomIcon } from './CustomIcon';

export function AutoRickshaw(props: IconProps) {
  return (
    <CustomIcon {...props}>
      <path d="M5 10 7 5.5h8l1.5 4.5" />
      <path d="M3.5 10h14l3 3.5v3H3.5z" />
      <path d="M10.5 10V5.5" />
      <circle cx="7.5" cy="17.5" r="1.75" />
      <circle cx="17" cy="17.5" r="1.75" />
    </CustomIcon>
  );
}
