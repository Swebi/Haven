import type { IconProps } from '@phosphor-icons/react';
import { CustomIcon } from './CustomIcon';

export function Badminton(props: IconProps) {
  return (
    <CustomIcon {...props}>
      <circle cx="7" cy="17" r="2.25" />
      <path d="M8.8 15.2 13 5.5M8.8 15.2 18.5 11M13 5.5a8 8 0 0 1 5.5 5.5M11.2 11.4l5-3.4M10 13.4l7-3" />
    </CustomIcon>
  );
}
