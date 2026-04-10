export interface RawVisit {
  from: string;
  to: string;
}

export interface NormalizedVisit {
  start: number; // Minutes from midnight
  end: number;   // Minutes from midnight
  originalFrom: string;
  originalTo: string;
}

export enum SegmentType {
  SPACE = 'SPACE',
  CLUSTER = 'CLUSTER'
}

export interface BaseSegment {
  type: SegmentType;
  duration: number; // In minutes, used for flex-grow
}

export interface SpaceSegment extends BaseSegment {
  type: SegmentType.SPACE;
}

export interface ClusterSegment extends BaseSegment {
  type: SegmentType.CLUSTER;
  visits: NormalizedVisit[];
}

export type TimelineSegment = SpaceSegment | ClusterSegment;