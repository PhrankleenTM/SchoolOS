import { useOutletContext } from 'react-router-dom';

export type PortalChild = {
  studentId: string;
  name: string;
  regNumber: string | null;
  classId: string | null;
  className: string | null;
  levelName: string | null;
  isSelf: boolean;
};

export type PortalContext = {
  studentId: string;
  children: PortalChild[];
  setStudentId: (id: string) => void;
  activeChild: PortalChild | undefined;
};

export function usePortalContext() {
  return useOutletContext<PortalContext>();
}

export function childClass(child?: PortalChild) {
  if (!child) return '';
  return child.levelName && child.className
    ? `${child.levelName} ${child.className}`
    : 'Unassigned';
}
