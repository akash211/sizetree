import {
  Archive,
  Code2,
  File as FileIcon,
  FileText,
  Film,
  Folder,
  Image as ImageIcon,
  Music,
  Package,
} from 'lucide-react';
import type { CategoryId } from '../lib/categories';

interface CategoryIconProps {
  category: CategoryId;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export default function CategoryIcon({ category, size = 16, strokeWidth = 2, className }: CategoryIconProps) {
  const common = { size, strokeWidth, className, 'aria-hidden': true as const };
  switch (category) {
    case 'folder':
      return <Folder {...common} />;
    case 'documents':
      return <FileText {...common} />;
    case 'images':
      return <ImageIcon {...common} />;
    case 'videos':
      return <Film {...common} />;
    case 'audio':
      return <Music {...common} />;
    case 'archives':
      return <Archive {...common} />;
    case 'code':
      return <Code2 {...common} />;
    case 'apps':
      return <Package {...common} />;
    default:
      return <FileIcon {...common} />;
  }
}
