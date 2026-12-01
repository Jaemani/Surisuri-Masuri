import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { TripRecorderState } from '../../telemetry/useTripRecorder';
import type { TripSessionSummary } from '../../telemetry/useTripRecorder';
import { RepairIntakeForm } from './RepairIntakeForm';
import { ServiceHelp } from './ServiceHelp';
import { ServiceBrand } from './ServiceBrand';
import { tripSaveMessage } from '../tripSaveMessage';
import { formatMoney, getRepairProgress, getSubsidyProgressPercent, getSubsidyRemaining, repairProgressSteps } from '../state';
import type { CreateRepairRequestInput, DeviceSummary, RepairWorkOrder, SubsidySummary } from '../types';
import { Card, colors, DemoBadge, ProductButton, ProductIcon, SectionHeading, StatusPill, Text, type ProductIconName } from './ProductUi';

type RecorderActions = {
  onStart: () => void;
  onResume: () => void;
  onStop: () => void;
};

type HomeProps = RecorderActions & {
  state: TripRecorderState;
  lastCompletedSession: TripSessionSummary | null;
  displayName: string;
  request: RepairWorkOrder | null;
  device: DeviceSummary;
  subsidy: SubsidySummary;
  onOpenRepairs: () => void;
};

function isBusy(state: TripRecorderState) {
  return state.phase === 'busy' || state.phase === 'initializing';
}

function friendlyError(state: TripRecorderState) {
  if (state.errorCode === 'location_services_disabled') return '휴대폰의 위치 서비스를 켜고 다시 시도해 주세요.';
  if (state.errorCode === 'database_unavailable') return '기록을 준비하지 못했어요. 앱을 한 번 다시 열어 주세요.';
  if (state.errorCode === 'precise_location_consent_required') return 'GPS는 꺼져 있어요. 동의 철회는 연결되면 전달하며, 다시 시작할 때 동의를 확인해요.';
  if (state.errorCode === 'capture_failed') return '기록이 잠시 멈췄어요. 아래 버튼을 눌러 다시 이어가 주세요.';
  return null;
}

export function UserHomeScreen({ state, lastCompletedSession, displayName, request, device, subsidy, onStart, onResume, onStop, onOpenRepairs }: HomeProps) {
  const { fontScale } = useWindowDimensions();
  const busy = isBusy(state);
  const error = friendlyError(state);
  const isRecording = state.phase === 'recording';
  const hasPausedTrip = Boolean(state.activeSession) && !isRecording;
  const savedMessage = lastCompletedSession ? tripSaveMessage(lastCompletedSession.acceptedSampleCount, state.pendingUploadCount) : null;

  return (
    <ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}>
      <ServiceBrand />
      <View style={[screenStyles.headerRow, fontScale > 1.5 && screenStyles.headerRowStacked]}>
        <View style={screenStyles.headerCopy}>
          <Text style={screenStyles.kicker}>오늘도 편안한 하루</Text>
          <Text accessibilityRole="header" style={screenStyles.greeting}>안녕하세요, {displayName.replace(/\s*님$/, '')}님</Text>
        </View>
        <DemoBadge />
      </View>

      {request ? <Pressable
        accessibilityLabel="진행 중인 수리 요청 보기"
        accessibilityRole="button"
        onPress={onOpenRepairs}
        style={({ pressed }) => [screenStyles.repairHero, pressed && screenStyles.pressed]}
      >
        <View style={screenStyles.repairHeroTop}>
          <View style={screenStyles.repairHeroIcon}><ProductIcon color={colors.orange} name="alert-circle-outline" size={24} /></View>
          <View style={screenStyles.repairHeroCopy}>
            <View style={screenStyles.repairHeroStatus}><Text style={screenStyles.cardEyebrow}>진행 중인 수리</Text><StatusPill label="수리센터 배정" tone="primary" /></View>
            <Text accessibilityRole="header" style={screenStyles.repairHeroTitle}>{request.title}</Text>
            <Text style={screenStyles.repairHeroDetail}>{request.repairer}</Text>
          </View>
        </View>
        <View style={screenStyles.nextAppointment}>
          <View><Text style={screenStyles.appointmentLabel}>다음 약속</Text><Text style={screenStyles.appointmentValue}>{request.visitAt}</Text></View>
          <ProductIcon color={colors.faint} name="chevron-right" size={28} />
        </View>
      </Pressable> : null}

      <View style={[screenStyles.homeSummaryRow, fontScale > 1.5 && screenStyles.verticalStack]}>
        <Card style={[screenStyles.homeSummaryCard, fontScale > 1.5 && screenStyles.fullWidthCard]}>
          <Text style={screenStyles.summaryLabel}>남은 수리 지원금</Text>
          <Text style={screenStyles.summaryValue}>{formatMoney(getSubsidyRemaining(subsidy))}</Text>
          <Text style={screenStyles.summaryDetail}>{subsidy.cycle}</Text>
        </Card>
        <Card style={[screenStyles.homeSummaryCard, fontScale > 1.5 && screenStyles.fullWidthCard]}>
          <Text style={screenStyles.summaryLabel}>내 기기 상태</Text>
          <Text style={screenStyles.summaryValue}>{device.status === 'healthy' ? '정상' : '확인 필요'}</Text>
          <Text style={screenStyles.summaryDetail}>{device.name}</Text>
        </Card>
      </View>

      <SectionHeading title="이동 사용량 기록" />
      <Card style={screenStyles.tripCard}>
        <View style={screenStyles.tripCardTop}>
          <View style={[screenStyles.tripIcon, isRecording && screenStyles.tripIconActive]}>
            <ProductIcon name={isRecording ? 'check-bold' : 'navigation-variant-outline'} size={28} />
          </View>
          <View style={screenStyles.tripCopy}>
            <Text style={screenStyles.cardEyebrow}>{isRecording ? 'GPS 켜짐 · 지금 기록 중' : 'GPS 꺼짐 · 선택 기능'}</Text>
            <Text accessibilityRole="header" style={screenStyles.tripTitle}>
              {isRecording ? '이동 사용량을 기록하고 있어요' : hasPausedTrip ? '잠시 멈춘 기록이 있어요' : '사용량 기록하기'}
            </Text>
            <Text style={screenStyles.tripDescription}>
              {isRecording
                ? state.captureMode === 'background' ? '이번 이동을 마칠 때까지 화면을 꺼도 기록해요.' : '이 화면을 사용하는 동안 기록해요.'
                : hasPausedTrip
                  ? '기록을 이어가거나 이번 이동을 마칠 수 있어요.'
                  : '점검 안내를 위한 선택 기능이에요.'}
            </Text>
          </View>
        </View>

        {state.phase === 'initializing' ? (
          <View style={screenStyles.loadingRow}><ActivityIndicator color={colors.primary} /><Text style={screenStyles.loadingText}>기록을 준비하고 있어요…</Text></View>
        ) : isRecording ? (
          <View style={screenStyles.recordingFooter}>
            <View><Text style={screenStyles.recordingLabel}>현재 이동</Text><Text style={screenStyles.recordingValue}>기록 중</Text></View>
            <ProductButton label="GPS 끄고 이동 마치기" onPress={onStop} variant="danger" />
          </View>
        ) : hasPausedTrip ? (
          <View style={screenStyles.buttonStack}>
            <ProductButton disabled={busy} label={busy ? '준비 중…' : '기록 이어가기'} onPress={onResume} icon="navigation-variant-outline" />
            <ProductButton disabled={busy} label="이번 이동 마치기" onPress={onStop} variant="quiet" />
          </View>
        ) : (
          <ProductButton disabled={busy} label={busy ? '준비 중…' : '이동 기록 시작'} onPress={onStart} icon="plus" />
        )}

        {error ? <View accessibilityRole="alert" style={screenStyles.errorBox}><Text style={screenStyles.errorText}>{error}</Text></View> : null}
      </Card>

      <Card style={screenStyles.privacyCard}>
        <Text style={screenStyles.privacyTitle}>내 기록은 안전하게 보관돼요</Text>
        <Text style={screenStyles.privacyText}>이동 기록은 먼저 휴대폰에 저장되고, 필요한 내용만 서비스에 전달돼요.</Text>
      </Card>
      {lastCompletedSession ? <View accessibilityLabel="최근 이동 기록 저장 완료"><Card style={screenStyles.savedTripCard}>
        <View style={screenStyles.savedTripIcon}><ProductIcon name="check-bold" size={20} /></View>
        <View style={screenStyles.savedTripCopy}>
          <Text style={screenStyles.savedTripTitle}>{savedMessage?.title}</Text>
          <Text style={screenStyles.savedTripText}>{formatSessionTime(lastCompletedSession)} · 휴대폰에 안전하게 보관됨</Text>
          <Text style={screenStyles.savedTripHint}>{savedMessage?.hint}</Text>
        </View>
      </Card></View> : null}
    </ScrollView>
  );
}

type RepairScreenProps = {
  initialCategory?: import('../repairIntake').RepairCategory;
  request: RepairWorkOrder | null;
  onCreateRequest: (input: CreateRepairRequestInput) => Promise<unknown>;
  onRefresh: () => Promise<unknown>;
  isDemo?: boolean;
};

export function UserRepairScreen({ request, onCreateRequest, onRefresh, isDemo = true, initialCategory }: RepairScreenProps) {
  const { fontScale } = useWindowDimensions();
  const isLargeText = fontScale > 1.5;
  const scrollRef = useRef<ScrollView>(null);
  const [showIntake, setShowIntake] = useState(Boolean(initialCategory));
  const currentIndex = request ? getRepairProgress(request.status).currentIndex : -1;
  const requestNumber = request?.id.split('-').pop() ?? request?.id;
  const completedTrackWidth = `${(Math.max(currentIndex, 0) / Math.max(repairProgressSteps.length - 1, 1)) * 100}%` as `${number}%`;
  const submitRequest = async (input: CreateRepairRequestInput) => { await onCreateRequest(input); setShowIntake(false); };
  const scrollToTop = () => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
  return (
    <ScrollView ref={scrollRef} contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}>
      <View style={screenStyles.pageHeader}><Text style={screenStyles.pageTitle}>수리 도움</Text><Text style={screenStyles.pageSubtitle}>걱정되는 점을 남기면 가까운 수리센터와 연결해 드려요.</Text></View>
      {request && !showIntake ? (
        <Card style={screenStyles.requestCard}>
          <View style={[screenStyles.cardHeaderRow, isLargeText && screenStyles.requestHeaderStacked]}><View style={screenStyles.requestHeaderCopy}><Text style={screenStyles.cardEyebrow}>{isDemo ? '데모 요청' : '수리 요청'} · 요청번호 {requestNumber}</Text><Text style={screenStyles.requestTitle}>{request.title}</Text></View><StatusPill label={request.status === 'completed' ? '완료' : '진행 중'} tone={request.status === 'completed' ? 'success' : 'primary'} /></View>
          <Text style={screenStyles.requestMeta}>{request.createdAt} 접수 · {request.repairer}</Text>
          {isLargeText ? <RepairVisitBox request={request} /> : null}
          {isLargeText ? (
            <View accessible accessibilityLabel={`수리 진행 단계, ${repairProgressSteps[currentIndex]?.label ?? '접수 전'}`} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: repairProgressSteps.length - 1, now: currentIndex }} style={screenStyles.stepperVertical}>
              {repairProgressSteps.map((step, index) => {
                const complete = index <= currentIndex;
                return (
                  <View key={step.status} style={[screenStyles.verticalStepItem, index === repairProgressSteps.length - 1 && screenStyles.verticalStepItemLast]}>
                    <View style={screenStyles.verticalStepRail}>
                      <View style={[screenStyles.stepCircle, complete && screenStyles.stepCircleComplete]}>{complete ? <ProductIcon color={colors.onPrimary} name="check-bold" size={15} /> : <Text style={screenStyles.stepNumber}>{index + 1}</Text>}</View>
                      {index < repairProgressSteps.length - 1 ? <View style={[screenStyles.verticalStepLine, index < currentIndex && screenStyles.verticalStepLineComplete]} /> : null}
                    </View>
                    <Text style={[screenStyles.verticalStepLabel, complete && screenStyles.stepLabelComplete]}>{step.label}</Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <View accessible accessibilityLabel={`수리 진행 단계, ${repairProgressSteps[currentIndex]?.label ?? '접수 전'}`} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: repairProgressSteps.length - 1, now: currentIndex }} style={screenStyles.stepper}>
              <View pointerEvents="none" style={screenStyles.stepTrack}><View style={[screenStyles.stepTrackComplete, { width: completedTrackWidth }]} /></View>
              {repairProgressSteps.map((step, index) => {
                const complete = index <= currentIndex;
                return (
                  <View key={step.status} style={screenStyles.stepItem}>
                    <View style={[screenStyles.stepCircle, complete && screenStyles.stepCircleComplete]}>{complete ? <ProductIcon color={colors.onPrimary} name="check-bold" size={15} /> : <Text style={screenStyles.stepNumber}>{index + 1}</Text>}</View>
                    <Text style={[screenStyles.stepLabel, complete && screenStyles.stepLabelComplete]}>{step.label}</Text>
                  </View>
                );
              })}
            </View>
          )}
          {!isLargeText ? <RepairVisitBox request={request} /> : null}
          <ProductButton label={isLargeText ? '새 요청 작성' : '새 수리 요청 작성'} onPress={() => setShowIntake(true)} variant="secondary" />
        </Card>
      ) : (
        <View>{request ? <ProductButton label="진행 중인 요청으로 돌아가기" onPress={() => setShowIntake(false)} variant="secondary" /> : null}<RepairIntakeForm initialCategory={initialCategory} onPhaseChange={scrollToTop} onRefresh={onRefresh} onSubmit={submitRequest} /></View>
      )}
      <SectionHeading title="이렇게 도와드려요" />
      <View style={[screenStyles.helpGrid, isLargeText && screenStyles.verticalStack]}><Card style={[screenStyles.helpCard, isLargeText && screenStyles.fullWidthCard]}><ProductIcon color={colors.primary} name="note-edit-outline" /><Text style={screenStyles.helpTitle}>증상 남기기</Text><Text style={screenStyles.helpText}>어떤 문제가 있는지 적어 주세요.</Text></Card><Card style={[screenStyles.helpCard, isLargeText && screenStyles.fullWidthCard]}><ProductIcon color={colors.primary} name="map-marker-radius-outline" /><Text style={screenStyles.helpTitle}>센터 연결</Text><Text style={screenStyles.helpText}>가까운 센터를 찾아요.</Text></Card></View>
      {isDemo ? <DemoBadge label="수리 요청·상태 데이터는 데모입니다" /> : null}
    </ScrollView>
  );
}

function RepairVisitBox({ request }: { request: RepairWorkOrder }) {
  return <View style={screenStyles.visitBox}><Text style={screenStyles.visitLabel}>다음 약속</Text><Text style={screenStyles.visitValue}>{request.visitAt}</Text><Text style={screenStyles.visitDetail}>방문 전 수리센터에서 전화드릴 예정이에요.</Text></View>;
}

export function UserDeviceScreen({ device, onOpenRepairs }: { device: DeviceSummary; onOpenRepairs: () => void }) {
  const { fontScale } = useWindowDimensions();
  const isLargeText = fontScale > 1.5;
  return (
    <ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}>
      <View style={screenStyles.pageHeader}><Text accessibilityRole="header" style={screenStyles.pageTitle}>내 기기</Text><Text style={screenStyles.pageSubtitle}>내 이동을 함께하는 기기의 기록을 한눈에 확인해요.</Text></View>
      <Card style={screenStyles.deviceCard}><View style={screenStyles.deviceVisual}><ProductIcon name="wheelchair-accessibility" size={38} /></View><View style={screenStyles.deviceDetails}><StatusPill label={device.status === 'healthy' ? '정상 작동' : '확인 필요'} tone={device.status === 'healthy' ? 'success' : 'orange'} /><Text style={screenStyles.deviceName}>{device.name}</Text><Text style={screenStyles.deviceNumber}>등록번호 {device.registrationNumber} · {device.registeredAt}</Text></View></Card>
      <SectionHeading title="기기 타임라인" />
      <Card style={screenStyles.timelineCard}>{device.timeline.map((item, index) => <View key={item.id} style={screenStyles.timelineRow}><View style={screenStyles.timelineRail}><View style={[screenStyles.timelineDot, stylesByTone[item.tone]]} />{index < device.timeline.length - 1 ? <View style={screenStyles.timelineLine} /> : null}</View><View style={screenStyles.timelineCopy}><Text style={screenStyles.timelineDate}>{item.date}</Text><Text style={screenStyles.timelineTitle}>{item.title}</Text><Text style={screenStyles.timelineDetail}>{item.detail}</Text></View></View>)}</Card>
      <Card style={[screenStyles.actionCard, isLargeText && screenStyles.actionCardStacked]}><View style={screenStyles.actionCopy}><Text style={screenStyles.actionTitle}>기기 상태가 걱정되나요?</Text><Text style={screenStyles.actionText}>간단한 증상을 남기고 도움을 받아보세요.</Text></View><View style={[screenStyles.actionButton, isLargeText && screenStyles.actionButtonFullWidth]}><ProductButton label="수리 도움" onPress={onOpenRepairs} variant="secondary" /></View></Card>
      {device.id.startsWith('demo-') ? <DemoBadge label="기기 이력은 검토용 데모 데이터입니다" /> : null}
    </ScrollView>
  );
}

export function UserSupportScreen({ subsidy }: { subsidy: SubsidySummary }) {
  const progress = getSubsidyProgressPercent(subsidy);
  return (
    <ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}>
      <View style={screenStyles.pageHeader}><Text style={screenStyles.pageTitle}>복지지원</Text><Text style={screenStyles.pageSubtitle}>받을 수 있는 지원과 사용 내역을 쉽게 확인해요.</Text></View>
      <Card style={screenStyles.subsidyCard}><View style={screenStyles.cardHeaderRow}><View><Text style={screenStyles.cardEyebrow}>{subsidy.cycle}</Text><Text style={screenStyles.subsidyTitle}>{subsidy.program}</Text></View><ProductIcon color={colors.primary} name="heart-outline" size={27} /></View><Text style={screenStyles.subsidyAmount}>{formatMoney(getSubsidyRemaining(subsidy))} <Text style={screenStyles.subsidyAmountUnit}>남았어요</Text></Text><View style={screenStyles.progressTrack}><View style={[screenStyles.progressFill, { width: `${progress}%` }]} /></View><View style={screenStyles.progressLabels}><Text style={screenStyles.progressLabel}>사용 {formatMoney(subsidy.used)}</Text><Text style={screenStyles.progressLabel}>전체 {formatMoney(subsidy.total)}</Text></View><View style={screenStyles.supportNote}><ProductIcon color={colors.primary} name="information-outline" size={19} /><Text style={screenStyles.supportNoteText}>{subsidy.note}</Text></View></Card>
      <SectionHeading title="지원 안내" />
      <Card style={screenStyles.infoCard}><InfoRow icon="check-bold" title="수리비 지원" detail="등록된 기기의 수리비 일부를 지원해요." /><InfoRow icon="phone-outline" title="도움이 필요할 때" detail="복지관 담당자에게 연결해 드릴게요." /><InfoRow icon="calendar-check-outline" title="다음 확인일" detail={subsidy.nextReview} last /></Card>
      <DemoBadge label="지원금 내역은 확인용 데모 데이터입니다" />
    </ScrollView>
  );
}

function InfoRow({ icon, title, detail, last = false }: { icon: ProductIconName; title: string; detail: string; last?: boolean }) {
  return <View style={[screenStyles.infoRow, last && screenStyles.infoRowLast]}><View style={screenStyles.infoIcon}><ProductIcon name={icon} size={18} /></View><View style={screenStyles.infoCopy}><Text style={screenStyles.infoTitle}>{title}</Text><Text style={screenStyles.infoDetail}>{detail}</Text></View><ProductIcon color={colors.faint} name="chevron-right" size={26} /></View>;
}

type SettingsProps = {
  displayName: string;
  state: TripRecorderState;
  onEnableBackground: () => void;
  onRevokeConsent?: () => void;
  onOpenPhoneSettings: () => void;
  onSwitchToRepairer?: () => void;
  onSignOut?: () => void;
  onDeleteAccount?: () => void;
};

function permissionLabel(state: TripRecorderState) {
  switch (state.permission) {
    case 'granted': return '허용됨';
    case 'denied_blocked': return '휴대폰 설정에서 허용해 주세요';
    case 'denied_can_ask': return '시작할 때 다시 확인할게요';
    case 'undetermined': return '아직 확인하지 않았어요';
    default: return '확인 중';
  }
}

export function UserSettingsScreen({ displayName, state, onEnableBackground, onRevokeConsent, onOpenPhoneSettings, onSwitchToRepairer, onSignOut, onDeleteAccount }: SettingsProps) {
  const backgroundReady = state.backgroundPermission === 'granted';
  return (
    <ScrollView contentContainerStyle={screenStyles.content} showsVerticalScrollIndicator={false}>
      <View style={screenStyles.pageHeader}><Text style={screenStyles.pageTitle}>설정·알림</Text><Text style={screenStyles.pageSubtitle}>필요할 때만 바꾸면 돼요.</Text></View>
      <Card style={screenStyles.profileCard}><View style={screenStyles.avatar}><Text style={screenStyles.avatarText}>{displayName.trim().slice(0, 1)}</Text></View><View style={screenStyles.profileCopy}><Text style={screenStyles.profileName}>{displayName}</Text><Text style={screenStyles.profileDetail}>성동구 복지관 등록 계정</Text></View><ProductIcon color={colors.faint} name="chevron-right" size={28} /></Card>
      <SectionHeading title="기록 설정" />
      <Text style={screenStyles.privacyText}>{state.phase === 'recording' ? 'GPS 켜짐 · 명시적으로 시작한 이번 이동만 기록 중' : 'GPS 꺼짐 · 시작 버튼을 눌러야 수집해요'}</Text>
      {onRevokeConsent ? <ProductButton label="GPS 끄고 위치 동의 철회" onPress={onRevokeConsent} variant="quiet" /> : null}
      {state.errorCode ? <View accessibilityRole="alert" style={screenStyles.errorBox}><Text style={screenStyles.errorText}>{friendlyError(state)}</Text></View> : null}
      <Card style={screenStyles.settingsCard}>
        <View style={screenStyles.settingRow}><View style={screenStyles.settingIcon}><ProductIcon name="crosshairs-gps" size={20} /></View><View style={screenStyles.settingCopy}><Text style={screenStyles.settingTitle}>휴대폰 위치 권한</Text><Text style={screenStyles.settingDetail}>{permissionLabel(state)} · 권한 허용만으로 기록은 시작되지 않아요</Text></View></View>
        <View style={screenStyles.settingRow}><View style={screenStyles.settingIcon}><ProductIcon name="clock-outline" size={20} /></View><View style={screenStyles.settingCopy}><Text style={screenStyles.settingTitle}>화면을 꺼도 기록하기</Text><Text style={screenStyles.settingDetail}>{backgroundReady ? '허용됨 · 직접 시작한 이동 중에만 사용해요' : state.phase === 'recording' ? '이번 이동을 화면이 꺼진 뒤에도 기록하도록 허용해요' : '이동 기록을 먼저 시작한 뒤 선택할 수 있어요'}</Text></View>{state.phase === 'recording' && state.backgroundAvailable && !backgroundReady ? <Pressable accessibilityRole="button" onPress={onEnableBackground} style={screenStyles.smallAction}><Text style={screenStyles.smallActionText}>허용</Text></Pressable> : <ProductIcon color={backgroundReady ? colors.success : colors.faint} name={backgroundReady ? 'check-bold' : 'minus'} size={21} />}</View>
        {state.permission === 'denied_blocked' ? <Pressable accessibilityRole="button" onPress={onOpenPhoneSettings} style={screenStyles.settingsLink}><Text style={screenStyles.settingsLinkText}>휴대폰 설정에서 위치 권한 열기</Text></Pressable> : null}
      </Card>
      <SectionHeading title="도움 및 개인정보" />
      <ServiceHelp />
      {onDeleteAccount ? <Pressable accessibilityRole="button" onPress={onDeleteAccount} style={screenStyles.signOutButton}><Text style={screenStyles.signOutText}>회원 탈퇴</Text></Pressable> : null}
      {onSwitchToRepairer ? <Pressable accessibilityRole="button" onPress={onSwitchToRepairer} style={({ pressed }) => [screenStyles.devSwitch, pressed && screenStyles.pressed]}><ProductIcon color={colors.muted} name="account-switch-outline" /><View style={screenStyles.devSwitchCopy}><Text style={screenStyles.devSwitchTitle}>개발용 역할 전환</Text><Text style={screenStyles.devSwitchText}>수리사 화면을 확인하는 데모 기능이에요.</Text></View><ProductIcon color={colors.faint} name="chevron-right" size={28} /></Pressable> : null}
      {onSignOut ? <Pressable accessibilityRole="button" onPress={onSignOut} style={({ pressed }) => [screenStyles.signOutButton, pressed && screenStyles.pressed]}><Text style={screenStyles.signOutText}>로그아웃</Text></Pressable> : null}
      {onSwitchToRepairer ? <DemoBadge label="김정자 님과 지원 내역은 데모 계정입니다" /> : null}
    </ScrollView>
  );
}

export function openPhoneSettings() {
  return Linking.openSettings().catch(() => undefined);
}

const screenStyles = StyleSheet.create({
  content: { backgroundColor: colors.canvas, flexGrow: 1, paddingBottom: 40, paddingHorizontal: 20, paddingTop: 24 },
  headerRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 12, justifyContent: 'space-between', marginBottom: 24 },
  headerRowStacked: { flexDirection: 'column' },
  headerCopy: { flex: 1, minWidth: 0 },
  kicker: { color: colors.primary, fontSize: 14, fontWeight: '800', marginBottom: 5 },
  greeting: { color: colors.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  repairHero: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 22, borderWidth: 1, marginBottom: 14, padding: 19 },
  repairHeroTop: { alignItems: 'flex-start', flexDirection: 'row' },
  repairHeroIcon: { alignItems: 'center', backgroundColor: colors.orangeWash, borderRadius: 16, height: 48, justifyContent: 'center', marginRight: 13, width: 48 },
  repairHeroCopy: { flex: 1 },
  repairHeroStatus: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  repairHeroTitle: { color: colors.ink, fontSize: 20, fontWeight: '800', lineHeight: 27, marginTop: 3 },
  repairHeroDetail: { color: colors.muted, fontSize: 14, marginTop: 5 },
  nextAppointment: { alignItems: 'center', backgroundColor: colors.canvas, borderRadius: 14, flexDirection: 'row', justifyContent: 'space-between', marginTop: 17, paddingHorizontal: 14, paddingVertical: 12 },
  appointmentLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  appointmentValue: { color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 3 },
  homeSummaryRow: { flexDirection: 'row', gap: 10, marginBottom: 25 },
  homeSummaryCard: { flex: 1, padding: 15 },
  verticalStack: { flexDirection: 'column' },
  fullWidthCard: { flex: 0, width: '100%' },
  summaryLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  summaryValue: { color: colors.ink, fontSize: 20, fontWeight: '800', marginTop: 6 },
  summaryDetail: { color: colors.faint, fontSize: 12, marginTop: 4 },
  tripCard: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder, marginBottom: 16 },
  tripCardTop: { flexDirection: 'row' },
  tripIcon: { alignItems: 'center', backgroundColor: colors.primaryBorder, borderRadius: 18, height: 54, justifyContent: 'center', marginRight: 14, width: 54 },
  tripIconActive: { backgroundColor: colors.primaryBorder },
  tripCopy: { flex: 1 },
  cardEyebrow: { color: colors.primary, fontSize: 13, fontWeight: '800', marginBottom: 5 },
  tripTitle: { color: colors.ink, fontSize: 20, fontWeight: '800', lineHeight: 27 },
  tripDescription: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 6 },
  recordingFooter: { alignItems: 'stretch', borderTopColor: colors.primaryBorder, borderTopWidth: 1, flexDirection: 'column', gap: 12, marginTop: 20, paddingTop: 18 },
  recordingLabel: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  recordingValue: { color: colors.primaryPressed, fontSize: 17, fontWeight: '800', marginTop: 2 },
  buttonStack: { gap: 10, marginTop: 20 },
  loadingRow: { alignItems: 'center', borderTopColor: colors.primaryBorder, borderTopWidth: 1, flexDirection: 'row', gap: 10, marginTop: 20, paddingTop: 18 },
  loadingText: { color: colors.muted, fontSize: 15 },
  errorBox: { backgroundColor: colors.dangerSoft, borderRadius: 12, marginTop: 14, padding: 12 },
  errorText: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  newsCard: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 18, borderWidth: 1, flexDirection: 'row', marginBottom: 24, padding: 16 },
  newsIcon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 14, height: 42, justifyContent: 'center', marginRight: 12, width: 42 },
  newsCopy: { flex: 1 },
  newsTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  newsDetail: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  privacyCard: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
  privacyTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  privacyText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 6 },
  savedTripCard: { alignItems: 'flex-start', backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder, flexDirection: 'row', marginBottom: 18, padding: 16 },
  savedTripIcon: { alignItems: 'center', backgroundColor: colors.primaryBorder, borderRadius: 18, height: 36, justifyContent: 'center', marginRight: 11, width: 36 },
  savedTripCopy: { flex: 1 },
  savedTripTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  savedTripText: { color: colors.primaryPressed, fontSize: 13, lineHeight: 19, marginTop: 4 },
  savedTripHint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  pressed: { opacity: 0.72 },
  pageHeader: { marginBottom: 16 },
  pageTitle: { color: colors.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  pageSubtitle: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 7 },
  cardHeaderRow: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between' },
  requestHeaderCopy: { flex: 1, minWidth: 0 },
  requestHeaderStacked: { flexDirection: 'column', gap: 10 },
  requestCard: { marginBottom: 28 },
  requestTitle: { color: colors.ink, fontSize: 20, fontWeight: '800', lineHeight: 27 },
  requestMeta: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 11 },
  stepper: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 18, marginTop: 18, position: 'relative' },
  stepTrack: { backgroundColor: colors.border, borderRadius: 2, height: 3, left: '12.5%', overflow: 'hidden', position: 'absolute', right: '12.5%', top: 12 },
  stepTrackComplete: { backgroundColor: colors.primaryBorder, height: '100%' },
  stepItem: { alignItems: 'center', flex: 1, position: 'relative', zIndex: 1 },
  stepCircle: { alignItems: 'center', backgroundColor: colors.subtle, borderRadius: 14, height: 28, justifyContent: 'center', width: 28 },
  stepCircleComplete: { backgroundColor: colors.primary },
  stepNumber: { color: colors.faint, fontSize: 12, fontWeight: '800' },
  stepNumberComplete: { color: colors.onPrimary },
  stepLabel: { color: colors.faint, fontSize: 11, fontWeight: '700', marginTop: 7, textAlign: 'center' },
  stepLabelComplete: { color: colors.primaryPressed },
  stepperVertical: { marginBottom: 18, marginTop: 18 },
  verticalStepItem: { flexDirection: 'row', gap: 12, minHeight: 62 },
  verticalStepItemLast: { minHeight: 34 },
  verticalStepRail: { alignItems: 'center', width: 28 },
  verticalStepLine: { backgroundColor: colors.border, flex: 1, marginVertical: 4, width: 3 },
  verticalStepLineComplete: { backgroundColor: colors.primaryBorder },
  verticalStepLabel: { color: colors.faint, flex: 1, fontSize: 15, fontWeight: '700', lineHeight: 22, paddingTop: 2 },
  visitBox: { backgroundColor: colors.canvas, borderRadius: 15, marginBottom: 14, padding: 14 },
  visitLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  visitValue: { color: colors.ink, fontSize: 17, fontWeight: '800', marginTop: 4 },
  visitDetail: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  emptyCard: { alignItems: 'center', marginBottom: 28, paddingVertical: 30 },
  emptyIcon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 30, height: 60, justifyContent: 'center', marginBottom: 14, width: 60 },
  emptyTitle: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginBottom: 18, marginTop: 7, textAlign: 'center' },
  helpGrid: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  helpCard: { flex: 1, minHeight: 130, padding: 16 },
  helpTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 10 },
  helpText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  deviceCard: { alignItems: 'center', flexDirection: 'row', marginBottom: 28 },
  deviceVisual: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 22, height: 82, justifyContent: 'center', marginRight: 15, width: 82 },
  deviceDetails: { flex: 1 },
  deviceName: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 10 },
  deviceNumber: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 4 },
  timelineCard: { marginBottom: 18 },
  timelineRow: { flexDirection: 'row', minHeight: 80 },
  timelineRail: { alignItems: 'center', marginRight: 13, width: 20 },
  timelineDot: { borderRadius: 7, height: 14, marginTop: 3, width: 14 },
  timelineDotSuccess: { backgroundColor: colors.success },
  timelineDotOrange: { backgroundColor: colors.orange },
  timelineDotBlue: { backgroundColor: colors.blue },
  timelineLine: { backgroundColor: colors.border, flex: 1, marginVertical: 4, width: 2 },
  timelineCopy: { flex: 1, paddingBottom: 18 },
  timelineDate: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  timelineTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 4 },
  timelineDetail: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  actionCard: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between', marginBottom: 18, padding: 16 },
  actionCardStacked: { alignItems: 'stretch', flexDirection: 'column' },
  actionCopy: { flex: 1, minWidth: 0 },
  actionButton: { flexShrink: 0, width: 112 },
  actionButtonFullWidth: { width: '100%' },
  actionTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  actionText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  subsidyCard: { marginBottom: 28 },
  subsidyTitle: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 3 },
  subsidyAmount: { color: colors.primaryPressed, fontSize: 32, fontWeight: '800', marginTop: 22 },
  subsidyAmountUnit: { color: colors.muted, fontSize: 15, fontWeight: '700' },
  progressTrack: { backgroundColor: colors.subtle, borderRadius: 5, height: 10, marginTop: 15, overflow: 'hidden' },
  progressFill: { backgroundColor: colors.primary, borderRadius: 5, height: 10 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  progressLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  supportNote: { alignItems: 'center', backgroundColor: colors.canvas, borderRadius: 12, flexDirection: 'row', marginTop: 18, padding: 11 },
  supportNoteText: { color: colors.muted, flex: 1, fontSize: 13, lineHeight: 19, marginLeft: 8 },
  infoCard: { marginBottom: 18 },
  infoRow: { alignItems: 'center', borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: 'row', paddingBottom: 15, paddingTop: 2 },
  infoRowLast: { borderBottomWidth: 0, paddingBottom: 2, paddingTop: 15 },
  infoIcon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 12, height: 36, justifyContent: 'center', marginRight: 11, width: 36 },
  infoCopy: { flex: 1 },
  infoTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  infoDetail: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  profileCard: { alignItems: 'center', flexDirection: 'row', marginBottom: 28 },
  profileCopy: { flex: 1, minWidth: 0 },
  avatar: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 25, height: 50, justifyContent: 'center', marginRight: 13, width: 50 },
  avatarText: { color: colors.primaryPressed, fontSize: 22, fontWeight: '800' },
  profileName: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  profileDetail: { color: colors.muted, fontSize: 13, marginTop: 4 },
  settingsCard: { marginBottom: 28, paddingVertical: 8 },
  settingRow: { alignItems: 'center', borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: 'row', minHeight: 76, paddingVertical: 10 },
  settingRowLast: { borderBottomWidth: 0 },
  settingIcon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 12, height: 36, justifyContent: 'center', marginRight: 11, width: 36 },
  settingCopy: { flex: 1 },
  settingTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  settingDetail: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  toggle: { backgroundColor: colors.border, borderRadius: 15, height: 28, justifyContent: 'center', padding: 3, width: 48 },
  toggleOn: { backgroundColor: colors.primary },
  toggleKnob: { backgroundColor: colors.onPrimary, borderRadius: 11, height: 22, width: 22 },
  toggleKnobOn: { alignSelf: 'flex-end' },
  smallAction: { backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8 },
  smallActionText: { color: colors.primaryPressed, fontSize: 13, fontWeight: '800' },
  settingsLink: { borderTopColor: colors.border, borderTopWidth: 1, marginTop: 4, paddingTop: 15 },
  settingsLinkText: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  devSwitch: { alignItems: 'center', backgroundColor: colors.subtle, borderRadius: 18, flexDirection: 'row', marginBottom: 18, padding: 15 },
  devSwitchCopy: { flex: 1, marginLeft: 11 },
  devSwitchTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  devSwitchText: { color: colors.muted, fontSize: 12, marginTop: 4 },
  signOutButton: { alignItems: 'center', borderColor: colors.border, borderRadius: 14, borderWidth: 1, justifyContent: 'center', marginBottom: 18, minHeight: 52 },
  signOutText: { color: colors.primaryPressed, fontSize: 16, fontWeight: '800' },
});

function formatSessionTime(session: TripSessionSummary) {
  const started = Date.parse(session.startedAt);
  const ended = session.endedAt ? Date.parse(session.endedAt) : Number.NaN;
  if (!Number.isFinite(started) || !Number.isFinite(ended) || ended < started) return '이동 기록 1건';
  const minutes = Math.max(1, Math.round((ended - started) / 60_000));
  return `${minutes}분 동안 기록`;
}

const stylesByTone = {
  success: screenStyles.timelineDotSuccess,
  orange: screenStyles.timelineDotOrange,
  blue: screenStyles.timelineDotBlue,
};
