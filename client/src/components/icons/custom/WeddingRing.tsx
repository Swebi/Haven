import type { IconProps } from '@phosphor-icons/react';
import { CustomIcon } from './CustomIcon';

export function WeddingRing(props: IconProps) {
  return (
    <CustomIcon {...props}>
      <circle cx="12" cy="15" r="5.5" />
      <path d="m9.5 6.5 2.5-3 2.5 3-2.5 2.5zM9.5 6.5h5" />
    </CustomIcon>
  );
}
