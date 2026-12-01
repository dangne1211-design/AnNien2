import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAnNhien } from '../../context/AnNhienContext';
import { ASSETS } from '../../data/initialData';
import { UserRole } from '../../types/annhien';

export const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 30,
  mass: 0.9,
};

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 32,
  mass: 0.8,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 370,
  damping: 34,
  mass: 0.9,
};

export type BrandTransitionVariant = 'launch' | 'login' | 'role_switch' | 'loading';

export interface BrandTransitionState {
  visible: boolean;
  variant: BrandTransitionVariant;
  title: string;
  subtitle: string;
  accentRole: UserRole | 'brand';
}

const ROLE_AURA_THEMES: Record<
  UserRole | 'brand',
  {
    ringPrimary: string;
    ringSecondary: string;
    radialGlow: string;
    kickerText: string;
    barColor: string;
  }
> = {
  brand: {
    ringPrimary: 'rgba(176, 131, 71, 0.38)',
    ringSecondary: 'rgba(255, 138, 91, 0.28)',
    radialGlow: 'rgba(232, 198, 152, 0.34)',
    kickerText: '#8A7152',
    barColor: '#B08347',
  },
  senior: {
    ringPrimary: 'rgba(255, 138, 91, 0.42)',
    ringSecondary: 'rgba(176, 131, 71, 0.30)',
    radialGlow: 'rgba(255, 178, 138, 0.30)',
    kickerText: '#C84B1B',
    barColor: '#E26B3B',
  },
  family: {
    ringPrimary: 'rgba(46, 125, 50, 0.34)',
    ringSecondary: 'rgba(176, 131, 71, 0.28)',
    radialGlow: 'rgba(182, 224, 186, 0.28)',
    kickerText: '#2E7D32',
    barColor: '#2E7D32',
  },
  volunteer: {
    ringPrimary: 'rgba(176, 131, 71, 0.42)',
    ringSecondary: 'rgba(226, 107, 59, 0.26)',
    radialGlow: 'rgba(241, 208, 154, 0.32)',
    kickerText: '#9A6E2F',
    barColor: '#B08347',
  },
  admin: {
    ringPrimary: 'rgba(176, 131, 71, 0.44)',
    ringSecondary: 'rgba(35, 31, 28, 0.20)',
    radialGlow: 'rgba(218, 190, 146, 0.34)',
    kickerText: '#615A52',
    barColor: '#231F1C',
  },
};

interface BrandTransitionOverlayProps {
  state: BrandTransitionState;
  onSkip?: () => void;
}

/**
 * Full-viewport warm entrance & role transition overlay featuring
 * blooming champagne aura rings and the An Niên emblem.
 */
export const BrandTransitionOverlay: React.FC<BrandTransitionOverlayProps> = ({
  state,
  onSkip,
}) => {
  const theme = ROLE_AURA_THEMES[state.accentRole] ?? ROLE_AURA_THEMES.brand;
  const isLoading = state.variant === 'loading';
  const isLaunch = state.variant === 'launch';
  const canSkip = !isLoading && Boolean(onSkip);

  return (
    <AnimatePresence>
      {state.visible && (
        <motion.div
          key={`brand-transition-${state.variant}-${state.accentRole}`}
          role="status"
          aria-live="polite"
          aria-label={state.title}
          onClick={canSkip ? onSkip : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.025 }}
          transition={{ duration: 0.28, ease: EASE_SMOOTH }}
          className={`absolute inset-0 z-[70] flex flex-col items-center justify-center px-7 text-center select-none overflow-hidden bg-[#FAF9F6] ${
            canSkip ? 'cursor-pointer' : ''
          }`}
        >
          {/* Soft Warm Radial Atmosphere */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1.06 }}
            exit={{ opacity: 0, scale: 1.18 }}
            transition={{ duration: isLaunch ? 0.95 : 0.55, ease: EASE_SMOOTH }}
            className="absolute w-[340px] h-[340px] rounded-full pointer-events-none"
            style={{
              background: `radial-gradient(circle, ${theme.radialGlow} 0%, rgba(250, 249, 246, 0) 70%)`,
            }}
          />

          {/* Emblem + Concentric Blooming Aura Rings */}
          <div className="relative flex items-center justify-center w-36 h-36 mb-4">
            {/* Outer Aura Ring */}
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.62 }}
              animate={
                isLoading
                  ? { opacity: [0.18, 0.42, 0.18], scale: [0.92, 1.38, 0.92] }
                  : { opacity: [0, 0.44, 0.12], scale: [0.68, 1.38, 1.52] }
              }
              transition={
                isLoading
                  ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: isLaunch ? 1.15 : 0.68, ease: EASE_SMOOTH }
              }
              className="absolute w-24 h-24 rounded-full pointer-events-none"
              style={{ border: `1.5px solid ${theme.ringSecondary}` }}
            />

            {/* Inner Aura Ring */}
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.74 }}
              animate={
                isLoading
                  ? { opacity: [0.28, 0.58, 0.28], scale: [0.96, 1.2, 0.96] }
                  : { opacity: [0, 0.62, 0.22], scale: [0.76, 1.16, 1.26] }
              }
              transition={
                isLoading
                  ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut', delay: 0.15 }
                  : { duration: isLaunch ? 0.95 : 0.58, ease: EASE_SMOOTH, delay: 0.06 }
              }
              className="absolute w-24 h-24 rounded-full pointer-events-none"
              style={{ border: `1.5px solid ${theme.ringPrimary}` }}
            />

            {/* Logo Medallion */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -4 }}
              transition={{ ...SPRING_GENTLE, delay: 0.03 }}
              className="relative w-24 h-24 rounded-[28px] bg-white border border-[#E3D8C8] p-3.5 shadow-[0_18px_38px_-16px_rgba(35,31,28,0.24)] flex items-center justify-center overflow-hidden"
            >
              <img
                src={ASSETS.logo}
                alt="Logo An Niên"
                className="w-full h-full object-contain relative z-10"
              />
              {/* Soft Diagonal Sheen Sweep */}
              <motion.span
                aria-hidden="true"
                initial={{ x: '-130%', opacity: 0 }}
                animate={{ x: '150%', opacity: [0, 0.7, 0] }}
                transition={{
                  duration: isLaunch ? 0.9 : 0.6,
                  delay: 0.18,
                  ease: EASE_SMOOTH,
                }}
                className="absolute inset-y-0 w-10 -skew-x-12 pointer-events-none z-20"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,248,236,0.85) 50%, rgba(255,255,255,0) 100%)',
                }}
              />
            </motion.div>
          </div>

          {/* Editorial Brand Title & Context Subtitle */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.36, delay: 0.1, ease: EASE_SMOOTH }}
            className="space-y-1.5 relative z-10 max-w-[290px]"
          >
            <h1 className="font-editorial text-[30px] font-bold tracking-tight text-[#231F1C] leading-tight">
              {state.title}
            </h1>
            <p
              className="text-xs font-semibold leading-relaxed"
              style={{ color: theme.kickerText }}
            >
              {state.subtitle}
            </p>
          </motion.div>

          {/* Subtle Warm Progress Hairline */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25, delay: 0.18 }}
            className="mt-7 w-24 h-1 rounded-full bg-[#EAE2D6] overflow-hidden relative z-10"
            aria-hidden="true"
          >
            <motion.span
              className="block h-full rounded-full origin-left"
              style={{ backgroundColor: theme.barColor }}
              initial={{ scaleX: 0.08, x: isLoading ? '-30%' : '0%' }}
              animate={
                isLoading
                  ? { scaleX: [0.25, 0.65, 0.25], x: ['-20%', '120%', '-20%'] }
                  : { scaleX: 1 }
              }
              transition={
                isLoading
                  ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: isLaunch ? 1.05 : 0.58, ease: EASE_SMOOTH }
              }
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface BrandLogoMarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  surface?: 'light' | 'dark';
  showAuraOnMount?: boolean;
  interactive?: boolean;
  alt?: string;
  className?: string;
}

const LOGO_SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-6 h-6 rounded-full p-0.5',
  sm: 'w-9 h-9 rounded-full p-1',
  md: 'w-10 h-10 rounded-2xl p-1',
  lg: 'w-20 h-20 rounded-3xl p-3',
};

/**
 * Reusable animated An Niên logo medallion with a warm single-bloom aura
 * on mount and gentle tactile spring interaction.
 */
export const BrandLogoMark: React.FC<BrandLogoMarkProps> = ({
  size = 'sm',
  surface = 'light',
  showAuraOnMount = true,
  interactive = true,
  alt = 'Logo An Niên',
  className = '',
}) => {
  const isCircle = size === 'xs' || size === 'sm';
  const ringRadius = isCircle ? 'rounded-full' : size === 'lg' ? 'rounded-3xl' : 'rounded-2xl';
  const surfaceClasses =
    surface === 'dark'
      ? 'bg-white border border-[#F5C689]/35 shadow-[0_6px_18px_-8px_rgba(245,198,137,0.45)]'
      : 'bg-white border border-[#E2D9CB] shadow-[0_8px_20px_-12px_rgba(35,31,28,0.24)]';

  return (
    <motion.div
      initial={showAuraOnMount ? { opacity: 0, scale: 0.86 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={SPRING_GENTLE}
      whileHover={interactive ? { scale: 1.06 } : undefined}
      whileTap={interactive ? { scale: 0.94 } : undefined}
      className={`relative shrink-0 flex items-center justify-center ${LOGO_SIZE_CLASSES[size]} ${surfaceClasses} ${className}`}
    >
      {showAuraOnMount && (
        <motion.span
          aria-hidden="true"
          initial={{ opacity: 0.55, scale: 0.9 }}
          animate={{ opacity: 0, scale: size === 'lg' ? 1.32 : 1.48 }}
          transition={{ duration: 0.85, ease: EASE_SMOOTH }}
          className={`absolute inset-0 pointer-events-none ${ringRadius}`}
          style={{
            border:
              surface === 'dark'
                ? '1.5px solid rgba(245, 198, 137, 0.7)'
                : '1.5px solid rgba(176, 131, 71, 0.55)',
          }}
        />
      )}
      <img
        src={ASSETS.logo}
        alt={alt}
        className="w-full h-full object-contain relative z-10 select-none"
      />
    </motion.div>
  );
};

interface AnimatedTabPanelProps {
  tabKey: string;
  tabOrder?: readonly string[];
  variant?: 'slide' | 'fade';
  children: React.ReactNode;
  className?: string;
}

interface TabTransitionContext {
  dir: number;
  mode: 'slide' | 'fade';
}

const TAB_PANEL_VARIANTS = {
  enter: ({ dir, mode }: TabTransitionContext) =>
    mode === 'slide' && dir !== 0
      ? { opacity: 0, x: dir * 28, y: 0 }
      : { opacity: 0, x: 0, y: 10 },
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    pointerEvents: 'auto' as const,
    transition: {
      x: { duration: 0.28, ease: EASE_SMOOTH },
      y: { duration: 0.24, ease: EASE_SMOOTH },
      opacity: { duration: 0.2, ease: EASE_SMOOTH },
    },
  },
  exit: ({ dir, mode }: TabTransitionContext) => ({
    opacity: 0,
    x: mode === 'slide' && dir !== 0 ? dir * -22 : 0,
    y: mode === 'slide' && dir !== 0 ? 0 : -6,
    pointerEvents: 'none' as const,
    transition: {
      x: { duration: 0.17, ease: EASE_SMOOTH },
      y: { duration: 0.15, ease: EASE_SMOOTH },
      opacity: { duration: 0.15, ease: EASE_SMOOTH },
    },
  }),
};

/**
 * Smooth bidirectional slide + fade transition for switching main tabs
 * (Dashboard, Lịch, Hồ sơ, Đối soát, etc.) driven by motion/react.
 * Uses AnimatePresence mode="popLayout" inside an overflow-clip stage so
 * outgoing tabs glide out cleanly while incoming tabs mount immediately
 * with zero blank-frame stalls or sticky-header breakage.
 */
export const AnimatedTabPanel: React.FC<AnimatedTabPanelProps> = ({
  tabKey,
  tabOrder,
  variant = 'slide',
  children,
  className = 'space-y-4',
}) => {
  const [nav, setNav] = useState<{ key: string; dir: number }>({
    key: tabKey,
    dir: 0,
  });

  let activeDir = nav.dir;

  if (nav.key !== tabKey) {
    let nextDir = 0;
    if (tabOrder && tabOrder.length > 0) {
      const prevIdx = tabOrder.indexOf(nav.key);
      const nextIdx = tabOrder.indexOf(tabKey);
      if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
        nextDir = nextIdx > prevIdx ? 1 : -1;
      }
    }
    activeDir = nextDir;
    setNav({ key: tabKey, dir: nextDir });
  }

  const transitionCtx: TabTransitionContext = {
    dir: activeDir,
    mode: variant,
  };

  return (
    <div className="relative overflow-clip -mx-2 px-2 -my-1 py-1">
      <AnimatePresence mode="popLayout" initial={false} custom={transitionCtx}>
        <motion.div
          key={tabKey}
          custom={transitionCtx}
          variants={TAB_PANEL_VARIANTS}
          initial="enter"
          animate="center"
          exit="exit"
          className={className}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

interface AnimatedRoleStageProps {
  roleKey: string;
  role: UserRole;
  roleOrder: readonly UserRole[];
  children: React.ReactNode;
  className?: string;
}

/**
 * Synchronized motion/react viewport stage for switching between the 4 Roles
 * (Người cao tuổi, Con cháu, CTV Sinh viên, Quản trị Admin) with directional
 * horizontal continuity and zero blank-frame stalls.
 */
export const AnimatedRoleStage: React.FC<AnimatedRoleStageProps> = ({
  roleKey,
  role,
  roleOrder,
  children,
  className = 'h-full',
}) => {
  const [stageNav, setStageNav] = useState<{
    key: string;
    role: UserRole;
    dir: number;
    hasSwitched: boolean;
  }>({
    key: roleKey,
    role,
    dir: 0,
    hasSwitched: false,
  });

  let activeDir = stageNav.dir;
  let hasSwitched = stageNav.hasSwitched;

  if (stageNav.key !== roleKey) {
    const prevIdx = roleOrder.indexOf(stageNav.role);
    const nextIdx = roleOrder.indexOf(role);
    const nextDir =
      prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx
        ? nextIdx > prevIdx
          ? 1
          : -1
        : 0;
    activeDir = nextDir;
    hasSwitched = true;
    setStageNav({ key: roleKey, role, dir: nextDir, hasSwitched: true });
  }

  return (
    <motion.div
      key={roleKey}
      initial={
        hasSwitched
          ? activeDir !== 0
            ? { opacity: 0, x: activeDir * 22 }
            : { opacity: 0, y: 8 }
          : false
      }
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_SMOOTH }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface MotionWaveBarsProps {
  variant?: 'warm' | 'recording';
  className?: string;
}

const WAVE_BAR_CONFIGS = {
  warm: [
    { heightClass: 'h-5', delay: 0 },
    { heightClass: 'h-6', delay: 0.15 },
    { heightClass: 'h-4', delay: 0.3 },
    { heightClass: 'h-6', delay: 0.1 },
  ],
  recording: [
    { heightClass: 'h-3', delay: 0 },
    { heightClass: 'h-4', delay: 0.14 },
    { heightClass: 'h-2.5', delay: 0.28 },
  ],
} as const;

/**
 * Synchronized motion/react audio waveform indicator replacing CSS waveBar keyframes.
 */
export const MotionWaveBars: React.FC<MotionWaveBarsProps> = ({
  variant = 'warm',
  className = '',
}) => {
  const bars = WAVE_BAR_CONFIGS[variant];
  const colorClass = variant === 'recording' ? 'w-0.5 bg-[#D32F2F]' : 'w-1 bg-[#FF8A5B]';
  const containerClass =
    variant === 'recording' ? 'flex items-center gap-0.5 h-4' : 'flex items-center gap-1 h-6';

  return (
    <div className={`${containerClass} ${className}`.trim()} aria-hidden="true">
      {bars.map((bar, index) => (
        <motion.span
          key={index}
          animate={{ scaleY: [0.32, 1, 0.32] }}
          transition={{
            duration: 0.75,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: bar.delay,
          }}
          style={{ originY: 0.5 }}
          className={`${colorClass} ${bar.heightClass} rounded-full`}
        />
      ))}
    </div>
  );
};

interface MotionAuraHaloProps {
  className?: string;
}

/**
 * Gentle motion/react ambient halo replacing manual CSS auraHaloBreath keyframes.
 */
export const MotionAuraHalo: React.FC<MotionAuraHaloProps> = ({
  className = 'absolute w-28 h-28 rounded-full pointer-events-none',
}) => {
  return (
    <motion.span
      aria-hidden="true"
      animate={{ opacity: [0.38, 0.62, 0.38], scale: [1, 1.08, 1] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
      className={className}
      style={{
        background:
          'radial-gradient(circle, rgba(226,189,138,0.34) 0%, rgba(250,249,246,0) 72%)',
      }}
    />
  );
};

interface AnimatedPageOverlayProps {
  open: boolean;
  overlayKey: string;
  variant?: 'push' | 'modal';
  zIndexClass?: string;
  children: React.ReactNode;
}

/**
 * Smooth full-viewport page push or modal elevation overlay for sub-screens
 * (e.g. Companion Detail, Community Certificate, Active Call, Emergency ID).
 */
export const AnimatedPageOverlay: React.FC<AnimatedPageOverlayProps> = ({
  open,
  overlayKey,
  variant = 'push',
  zIndexClass = 'z-30',
  children,
}) => {
  const isPush = variant === 'push';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key={overlayKey}
          initial={isPush ? { opacity: 0, x: 28 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={isPush ? { opacity: 0, x: 24 } : { opacity: 0, y: 12 }}
          transition={{ duration: 0.22, ease: EASE_SMOOTH }}
          className={`absolute inset-0 ${zIndexClass} flex flex-col overflow-hidden`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface StaggerGroupProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}

export const StaggerGroup: React.FC<StaggerGroupProps> = ({
  children,
  className = '',
  staggerDelay = 0.045,
}) => {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface StaggerItemProps {
  children: React.ReactNode;
  className?: string;
}

export const StaggerItem: React.FC<StaggerItemProps> = ({
  children,
  className = '',
}) => {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.26, ease: EASE_SMOOTH },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface AnimatedBottomSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  zIndexClass?: string;
  positionClass?: 'absolute' | 'fixed sm:absolute';
  backdropClass?: string;
  sheetClassName?: string;
  children: React.ReactNode;
}

/**
 * Standardized spring-driven Bottom Sheet with smooth backdrop fade
 * and exit choreography via AnimatePresence.
 */
export const AnimatedBottomSheet: React.FC<AnimatedBottomSheetProps> = ({
  open,
  onClose,
  ariaLabel,
  zIndexClass = 'z-50',
  positionClass = 'absolute',
  backdropClass = 'bg-[#231F1C]/50 backdrop-blur-xs',
  sheetClassName = 'w-full max-h-[88%] bg-[#FAF9F6] rounded-t-[28px] border-t border-[#E6DDD0] shadow-2xl flex flex-col overflow-hidden',
  children,
}) => {
  const { isDesktopLayout } = useAnNhien();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const resolvedSheetClassName = isDesktopLayout
    ? `${sheetClassName} !w-full !max-w-[560px] !max-h-[86vh] !rounded-[26px] !border !border-[#DFD5C6] shadow-[0_28px_72px_-20px_rgba(31,28,25,0.42)]`
    : sheetClassName;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_SMOOTH }}
          onClick={onClose}
          className={`${positionClass} inset-0 ${zIndexClass} ${backdropClass} flex ${
            isDesktopLayout ? 'items-center justify-center p-6' : 'items-end justify-center'
          }`}
        >
          <motion.div
            initial={
              isDesktopLayout
                ? { opacity: 0, scale: 0.96, y: 12 }
                : { y: '100%', opacity: 0.92 }
            }
            animate={
              isDesktopLayout ? { opacity: 1, scale: 1, y: 0 } : { y: 0, opacity: 1 }
            }
            exit={
              isDesktopLayout
                ? { opacity: 0, scale: 0.96, y: 8 }
                : { y: '100%', opacity: 0.9 }
            }
            transition={isDesktopLayout ? { duration: 0.2, ease: EASE_SMOOTH } : SPRING_SHEET}
            onClick={(e) => e.stopPropagation()}
            className={resolvedSheetClassName}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
