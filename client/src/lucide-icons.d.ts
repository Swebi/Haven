// Types for lucide's per-icon modules (the package only types its barrel).
declare module 'lucide-react/dist/esm/icons/*.mjs' {
  import type { LucideIcon } from '@/components/icons/lucide';
  const icon: LucideIcon;
  export default icon;
}
