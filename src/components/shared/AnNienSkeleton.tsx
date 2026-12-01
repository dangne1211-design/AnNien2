import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_SMOOTH } from './AnNienMotion';

export type SkeletonSurface = 'light' | 'dark';
export type SkeletonRadius = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'full';

const RADIUS_CLASSES: Record<SkeletonRadius, string> = {
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  '3xl': 'rounded-[24px]',
  full: 'rounded-full',
};

interface SkeletonBlockProps {
  className?: string;
  surface?: SkeletonSurface;
  radius?: SkeletonRadius;
  delay?: number;
}

/**
 * Unified GPU-composited warm shimmer bone block powered by motion/react.
 * Animates strictly via translateX on an inner sheen layer and automatically
 * honors <MotionConfig reducedMotion="user">.
 */
export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  className = 'h-4 w-full',
  surface = 'light',
  radius = 'lg',
  delay = 0,
}) => {
  const baseClass =
    surface === 'dark' ? 'bg-white/12' : 'bg-[#EFEAE2]';

  const sheenGradient =
    surface === 'dark'
      ? 'linear-gradient(90deg, rgba(245,198,137,0) 0%, rgba(245,198,137,0.24) 50%, rgba(245,198,137,0) 100%)'
      : 'linear-gradient(90deg, rgba(255,252,246,0) 0%, rgba(255,252,246,0.86) 50%, rgba(255,252,246,0) 100%)';

  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden shrink-0 ${baseClass} ${RADIUS_CLASSES[radius]} ${className}`}
    >
      <motion.span
        aria-hidden="true"
        initial={{ x: '-110%' }}
        animate={{ x: '110%' }}
        transition={{
          duration: 1.45,
          repeat: Infinity,
          ease: 'easeInOut',
          delay,
        }}
        className="absolute inset-0 pointer-events-none"
        style={{ background: sheenGradient }}
      />
    </div>
  );
};

interface SkeletonTextLinesProps {
  widths?: readonly string[];
  surface?: SkeletonSurface;
  lineHeightClass?: string;
  gapClass?: string;
  delayOffset?: number;
}

export const SkeletonTextLines: React.FC<SkeletonTextLinesProps> = ({
  widths = ['w-4/5', 'w-full', 'w-2/3'],
  surface = 'light',
  lineHeightClass = 'h-3',
  gapClass = 'space-y-2',
  delayOffset = 0,
}) => {
  return (
    <div className={gapClass} aria-hidden="true">
      {widths.map((w, idx) => (
        <SkeletonBlock
          key={`${w}-${idx}`}
          surface={surface}
          radius="md"
          delay={delayOffset + idx * 0.08}
          className={`${lineHeightClass} ${w}`}
        />
      ))}
    </div>
  );
};

/**
 * In-card shimmer skeleton tailored for the dark espresso AI Weekly Summary card
 * on Family Dashboard while Gemini summarizes health, medicine & Locket data.
 */
export const DarkSummaryCardSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang tổng hợp tóm tắt tuần thông minh"
      className="space-y-3 pt-2 border-t border-white/10"
    >
      <SkeletonBlock surface="dark" radius="md" className="h-4 w-5/6" delay={0} />
      <div className="space-y-2">
        <div className="rounded-xl bg-white/6 p-2.5 space-y-1.5">
          <SkeletonBlock surface="dark" radius="md" className="h-3 w-1/3" delay={0.08} />
          <SkeletonBlock surface="dark" radius="md" className="h-3 w-11/12" delay={0.14} />
        </div>
        <div className="rounded-xl bg-white/6 p-2.5 space-y-1.5">
          <SkeletonBlock surface="dark" radius="md" className="h-3 w-2/5" delay={0.18} />
          <SkeletonBlock surface="dark" radius="md" className="h-3 w-4/5" delay={0.24} />
        </div>
      </div>
      <div className="space-y-1.5 pt-0.5">
        <SkeletonBlock surface="dark" radius="md" className="h-2.5 w-2/5" delay={0.28} />
        <SkeletonBlock surface="dark" radius="md" className="h-3 w-full" delay={0.32} />
        <SkeletonBlock surface="dark" radius="md" className="h-3 w-3/4" delay={0.36} />
      </div>
    </div>
  );
};

/**
 * Unified Dashboard skeleton matching Family & Admin Dashboard card rhythm:
 * Dark espresso hero summary card + 2-column metric cards + care activity list card.
 */
export const DashboardSkeleton: React.FC<{
  ariaLabel?: string;
}> = ({ ariaLabel = 'Đang tải dữ liệu tổng quan' }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className="space-y-4"
    >
      {/* 1. Espresso Hero Card Skeleton */}
      <div className="rounded-[24px] bg-gradient-to-br from-[#26211E] via-[#2F2823] to-[#3B3028] p-4 space-y-3.5 border border-[#B08347]/35 shadow-[0_14px_30px_-14px_rgba(35,31,28,0.45)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <SkeletonBlock surface="dark" radius="xl" className="w-9 h-9" delay={0} />
            <div className="space-y-1.5 flex-1">
              <SkeletonBlock surface="dark" radius="md" className="h-3 w-36" delay={0.05} />
              <SkeletonBlock surface="dark" radius="md" className="h-2.5 w-24" delay={0.1} />
            </div>
          </div>
          <SkeletonBlock surface="dark" radius="xl" className="h-8 w-20" delay={0.12} />
        </div>
        <div className="space-y-2 pt-2 border-t border-white/10">
          <SkeletonBlock surface="dark" radius="md" className="h-5 w-3/4" delay={0.15} />
          <SkeletonTextLines
            surface="dark"
            widths={['w-full', 'w-5/6']}
            lineHeightClass="h-3"
            delayOffset={0.2}
          />
        </div>
      </div>

      {/* 2. Two-Column Metric Cards Skeleton */}
      <div className="grid grid-cols-2 gap-3">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="card-elevated rounded-2xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <SkeletonBlock radius="md" className="h-3 w-20" delay={0.08 + idx * 0.1} />
              <SkeletonBlock radius="full" className="w-5 h-5" delay={0.12 + idx * 0.1} />
            </div>
            <SkeletonBlock radius="lg" className="h-7 w-16" delay={0.16 + idx * 0.1} />
            <SkeletonBlock radius="md" className="h-2.5 w-24" delay={0.2 + idx * 0.1} />
          </div>
        ))}
      </div>

      {/* 3. Sleep / Health Trend Card Skeleton */}
      <div className="card-elevated rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBlock radius="md" className="h-4 w-40" delay={0.1} />
          <SkeletonBlock radius="lg" className="h-6 w-16" delay={0.15} />
        </div>
        <div className="grid grid-cols-7 gap-1.5 pt-1 items-end h-20">
          {['h-12', 'h-16', 'h-14', 'h-18', 'h-11', 'h-16', 'h-15'].map((h, i) => (
            <SkeletonBlock
              key={i}
              radius="lg"
              className={`w-full ${h}`}
              delay={0.06 * i}
            />
          ))}
        </div>
      </div>

      {/* 4. Activity Feed / Report Card Skeleton */}
      <div className="card-elevated rounded-2xl p-4 space-y-3.5">
        <SkeletonBlock radius="md" className="h-4 w-44" delay={0.12} />
        <div className="divide-y divide-[#F0EAE0]">
          {[0, 1].map((row) => (
            <div key={row} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
              <SkeletonBlock radius="xl" className="w-10 h-10" delay={0.1 + row * 0.12} />
              <div className="flex-1 space-y-2">
                <SkeletonBlock radius="md" className="h-3.5 w-3/5" delay={0.14 + row * 0.12} />
                <SkeletonBlock radius="md" className="h-3 w-full" delay={0.18 + row * 0.12} />
                <SkeletonBlock radius="md" className="h-2.5 w-2/5" delay={0.22 + row * 0.12} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * Unified Lịch (Schedule & Booking) skeleton matching both Family Booking/Tracker
 * and Volunteer Lịch ca layouts: quota/status banner + segmented bar + stacked shift cards.
 */
export const ScheduleSkeleton: React.FC<{
  variant?: 'family' | 'volunteer';
  ariaLabel?: string;
}> = ({ variant = 'family', ariaLabel = 'Đang tải lịch đồng hành' }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className="space-y-4"
    >
      {/* 1. Weekly Quota / Active Schedule Banner Skeleton */}
      <div className="rounded-2xl bg-white border border-[#E7DFD3] p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 flex-1">
            <SkeletonBlock radius="xl" className="w-9 h-9" delay={0} />
            <div className="flex-1 space-y-2">
              <SkeletonBlock radius="md" className="h-3.5 w-44" delay={0.06} />
              <SkeletonBlock radius="md" className="h-3 w-full" delay={0.12} />
              <SkeletonBlock radius="md" className="h-3 w-4/5" delay={0.16} />
            </div>
          </div>
          <SkeletonBlock radius="md" className="h-4 w-10" delay={0.1} />
        </div>
        <SkeletonBlock radius="full" className="h-2 w-full" delay={0.2} />
      </div>

      {/* 2. Segmented Filter Skeleton */}
      <div className="p-1 bg-[#EAE4DB]/70 rounded-xl grid grid-cols-3 gap-1">
        {[0, 1, 2].map((i) => (
          <SkeletonBlock
            key={i}
            radius="lg"
            className="h-9 w-full"
            delay={0.08 * i}
          />
        ))}
      </div>

      {/* 3. Optional Map / Tracker Preview Skeleton (Family Lịch) */}
      {variant === 'family' && (
        <div className="card-elevated rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <SkeletonBlock radius="md" className="h-4 w-44" delay={0.1} />
            <SkeletonBlock radius="md" className="h-3.5 w-20" delay={0.14} />
          </div>
          <SkeletonBlock radius="xl" className="h-36 w-full" delay={0.18} />
        </div>
      )}

      {/* 4. Stacked Schedule / Companion Cards */}
      <div className="space-y-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="card-elevated rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-start gap-3">
              <SkeletonBlock
                radius="xl"
                className="w-12 h-12"
                delay={0.08 + idx * 0.1}
              />
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <SkeletonBlock
                    radius="md"
                    className="h-4 w-36"
                    delay={0.12 + idx * 0.1}
                  />
                  <SkeletonBlock
                    radius="md"
                    className="h-3.5 w-16"
                    delay={0.14 + idx * 0.1}
                  />
                </div>
                <SkeletonBlock
                  radius="md"
                  className="h-3 w-48"
                  delay={0.16 + idx * 0.1}
                />
                <SkeletonBlock
                  radius="md"
                  className="h-3 w-32"
                  delay={0.2 + idx * 0.1}
                />
              </div>
            </div>
            <div className="pt-1 flex items-center gap-2">
              <SkeletonBlock
                radius="xl"
                className="h-11 flex-1"
                delay={0.22 + idx * 0.1}
              />
              <SkeletonBlock
                radius="xl"
                className="h-11 w-24"
                delay={0.26 + idx * 0.1}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Senior-scale warm dashboard skeleton matching SeniorView's generous card proportions:
 * Large Locket photo/message frame + oversized medicine/activity schedule rows.
 */
export const SeniorDashboardSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang tải bảng chăm sóc hàng ngày"
      className="space-y-5"
    >
      {/* 1. Large Locket Frame Skeleton */}
      <div className="card-elevated rounded-[28px] overflow-hidden">
        <SkeletonBlock radius="sm" className="aspect-[4/3] w-full" delay={0} />
        <div className="p-4 space-y-3.5">
          <SkeletonTextLines
            widths={['w-full', 'w-4/5']}
            lineHeightClass="h-4"
            delayOffset={0.1}
          />
          <SkeletonBlock radius="2xl" className="h-14 w-full" delay={0.18} />
          <SkeletonBlock radius="2xl" className="h-14 w-full" delay={0.24} />
        </div>
      </div>

      {/* 2. Daily Schedule & Medicine Reminder Card Skeleton */}
      <div className="card-elevated rounded-[28px] p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <SkeletonBlock radius="md" className="h-5 w-44" delay={0.1} />
          <SkeletonBlock radius="md" className="h-4 w-16" delay={0.14} />
        </div>
        {[0, 1].map((i) => (
          <div
            key={i}
            className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3.5 flex items-center justify-between gap-3"
          >
            <div className="space-y-2 flex-1">
              <SkeletonBlock radius="md" className="h-4 w-24" delay={0.12 + i * 0.1} />
              <SkeletonBlock radius="md" className="h-5 w-4/5" delay={0.18 + i * 0.1} />
            </div>
            <SkeletonBlock radius="2xl" className="h-12 w-24" delay={0.22 + i * 0.1} />
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Full-viewport initial loading shell replacing static empty #FAF9F6 backgrounds
 * during initial Firebase/Cloud SQL profile hydration.
 */
export const AppBootSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang đồng bộ dữ liệu An Niên"
      className="flex flex-col h-full bg-[#FAF9F6]"
    >
      {/* Top Bar Skeleton */}
      <div className="px-4 py-3.5 bg-white border-b border-[#E7DFD3] flex items-center justify-between gap-3 shrink-0">
        <div className="space-y-1.5 flex-1">
          <SkeletonBlock radius="md" className="h-3 w-28" delay={0} />
          <SkeletonBlock radius="md" className="h-4 w-44" delay={0.06} />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <SkeletonBlock radius="full" className="h-10 w-20" delay={0.1} />
          <SkeletonBlock radius="full" className="h-10 w-10" delay={0.14} />
        </div>
      </div>

      {/* Main Content Skeleton */}
      <div className="flex-1 overflow-hidden px-4 py-4">
        <DashboardSkeleton ariaLabel="Đang đồng bộ không gian An Niên" />
      </div>

      {/* Bottom Tab Bar Skeleton */}
      <div className="h-16 bg-white border-t border-[#E7DFD3] px-4 grid grid-cols-3 items-center gap-4 shrink-0">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <SkeletonBlock radius="md" className="w-5 h-5" delay={0.06 * i} />
            <SkeletonBlock radius="md" className="h-2.5 w-14" delay={0.06 * i + 0.05} />
          </div>
        ))}
      </div>
    </div>
  );
};

interface SkeletonContentSwapProps {
  isLoading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  contentKey?: string;
  className?: string;
}

/**
 * Smooth motion/react cross-fade between a skeleton placeholder and live content
 * with zero layout jump and crisp settling curve.
 */
export const SkeletonContentSwap: React.FC<SkeletonContentSwapProps> = ({
  isLoading,
  skeleton,
  children,
  contentKey = 'loaded',
  className = 'space-y-4',
}) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {isLoading ? (
        <motion.div
          key="skeleton-state"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
        >
          {skeleton}
        </motion.div>
      ) : (
        <motion.div
          key={`content-${contentKey}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE_SMOOTH }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
