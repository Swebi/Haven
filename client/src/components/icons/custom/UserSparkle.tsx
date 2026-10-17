import type { IconProps } from '@phosphor-icons/react';
import { CustomIcon } from './CustomIcon';

export function UserSparkle(props: IconProps) {
  return (
    <CustomIcon {...props}>
      <circle cx="10" cy="9" r="3.5" />
      <path d="M3.5 20.5c0-3.8 2.8-6.5 6.5-6.5s6.5 2.7 6.5 6.5" />
      <path d="M18.5 2.5c0 2.2.8 3 3 3-2.2 0-3 .8-3 3 0-2.2-.8-3-3-3 2.2 0 3-.8 3-3z" />
    </CustomIcon>
  );
}
