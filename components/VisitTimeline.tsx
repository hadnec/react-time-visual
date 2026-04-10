import React, { useMemo } from 'react';
import { RawVisit, NormalizedVisit, TimelineSegment, SegmentType, SpaceSegment, ClusterSegment } from '../types';

interface VisitTimelineProps {
  data: RawVisit[];
}

const MINUTES_IN_DAY = 1440; // 24 * 60

/**
 * Helper to parse ISO string to minutes from midnight
 */
const getMinutesFromMidnight = (isoString: string): number => {
  const date = new Date(isoString);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
};

const VisitTimeline: React.FC<VisitTimelineProps> = ({ data }) => {
  
  // 1. Process Data: Sort, Normalize, and Group
  const segments = useMemo<TimelineSegment[]>(() => {
    if (!data.length) {
      return [{ type: SegmentType.SPACE, duration: MINUTES_IN_DAY }];
    }

    // Sort by raw time first
    const sortedRaw = [...data].sort((a, b) => 
      new Date(a.from).getTime() - new Date(b.from).getTime()
    );

    // Normalize and handle midnight splitting
    const normalizedVisits: NormalizedVisit[] = [];
    
    sortedRaw.forEach(v => {
      const start = getMinutesFromMidnight(v.from);
      const end = getMinutesFromMidnight(v.to);
      
      // If end < start, it implies the visit crosses midnight.
      // We split this into two segments: one ending at 24:00, one starting at 00:00.
      if (end < start) {
        // Part 1: Start -> 24:00
        normalizedVisits.push({
          start: start,
          end: MINUTES_IN_DAY,
          originalFrom: v.from,
          originalTo: '24:00'
        });
        // Part 2: 00:00 -> End
        normalizedVisits.push({
          start: 0,
          end: end,
          originalFrom: '00:00',
          originalTo: v.to
        });
      } else {
        normalizedVisits.push({
          start,
          end,
          originalFrom: v.from,
          originalTo: v.to
        });
      }
    });

    // Re-sort normalized visits because a split segment (00:00) needs to be at the start
    normalizedVisits.sort((a, b) => a.start - b.start);

    const result: TimelineSegment[] = [];
    let currentTimePointer = 0;
    
    // Grouping Logic
    let currentCluster: NormalizedVisit[] = [];
    
    for (let i = 0; i < normalizedVisits.length; i++) {
      const visit = normalizedVisits[i];
      
      // Calculate gap from the previous visit in the cluster
      const previousVisit = currentCluster.length > 0 ? currentCluster[currentCluster.length - 1] : null;
      
      if (previousVisit) {
        const gap = visit.start - previousVisit.end;
        
        if (gap <= 15) {
          // Merge condition met: Add to current cluster
          currentCluster.push(visit);
          continue; 
        } else {
          // Gap > 15: Finalize previous cluster
          const clusterStart = currentCluster[0].start;
          const clusterEnd = currentCluster[currentCluster.length - 1].end;
          
          // Add space before cluster if needed
          if (clusterStart > currentTimePointer) {
             result.push({
               type: SegmentType.SPACE,
               duration: clusterStart - currentTimePointer
             });
          }

          // Add the cluster itself
          result.push({
            type: SegmentType.CLUSTER,
            duration: Math.max(1, clusterEnd - clusterStart), 
            visits: [...currentCluster]
          });

          // Update pointer
          currentTimePointer = clusterEnd;
          
          // Start new cluster with current visit
          currentCluster = [visit];
        }
      } else {
        // First item ever
        currentCluster.push(visit);
      }
    }

    // Handle the final holding cluster
    if (currentCluster.length > 0) {
      const clusterStart = currentCluster[0].start;
      const clusterEnd = currentCluster[currentCluster.length - 1].end;
      
      if (clusterStart > currentTimePointer) {
        result.push({
          type: SegmentType.SPACE,
          duration: clusterStart - currentTimePointer
        });
      }

      result.push({
        type: SegmentType.CLUSTER,
        duration: Math.max(1, clusterEnd - clusterStart),
        visits: [...currentCluster]
      });
      
      currentTimePointer = clusterEnd;
    }

    // Fill remaining day
    if (currentTimePointer < MINUTES_IN_DAY) {
      result.push({
        type: SegmentType.SPACE,
        duration: MINUTES_IN_DAY - currentTimePointer
      });
    }

    return result;
  }, [data]);

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Header Info */}
      <div className="flex justify-between text-gray-700 font-medium px-1">
        <span>Timeline (24h)</span>
        <span>{data.length} visits</span>
      </div>

      {/* The Timeline Container */}
      <div className="w-full h-12 bg-teal-100/50 rounded-full flex items-center overflow-hidden px-1 box-border">
        {segments.map((segment, index) => {
          if (segment.type === SegmentType.SPACE) {
            return (
              <div 
                key={`space-${index}`}
                className="h-full min-w-[5px]"
                style={{ flexGrow: segment.duration }}
              />
            );
          }

          const cluster = segment as ClusterSegment;
          return (
            <div 
              key={`cluster-${index}`}
              className="flex items-center min-w-fit h-full"
              style={{ flexGrow: cluster.duration }}
            >
              {cluster.visits.map((visit, vIndex) => {
                const isLast = vIndex === cluster.visits.length - 1;
                
                // --- TRICK FOR OVERLAP WITHOUT ABSOLUTE/MARGIN/RELATIVE ---
                // Use a flex item wrapper with a constrained width.
                // The circle inside has a fixed width larger than the wrapper.
                // 'overflow-visible' allows the circle to spill out.
                // Because standard DOM flow places subsequent elements on top,
                // the next wrapper will cover the spilled part of this circle.
                // No 'position: relative' or 'absolute' is used.
                
                return (
                  <div 
                    key={`${visit.originalFrom}-${vIndex}`}
                    className={`
                      flex items-center justify-start 
                      h-6 overflow-visible
                      ${isLast ? 'w-[24px]' : 'w-[14px]'} 
                    `}
                    title={`${visit.originalFrom} - ${visit.originalTo}`}
                  >
                     <div className="w-[24px] h-[24px] min-w-[24px] bg-teal-500 rounded-full border-[2px] border-teal-100 box-border shadow-sm z-10 hover:bg-teal-600 transition-colors" />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      
      {/* Time Legend */}
      <div className="w-full flex justify-between text-xs text-gray-400 px-2">
        <span>00:00</span>
        <span>12:00</span>
        <span>23:59</span>
      </div>
    </div>
  );
};

export default VisitTimeline;