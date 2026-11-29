/**
 * Huvudapplikation för Skolåret.se – Årshjul & Terminsöversikt (Steg 1).
 *
 * Funktioner i Steg 1:
 * - Startsida ("Skolåret.se") med val av skola, läslösenord, testlösenordsruta & "Lägg till ny skola"
 * - Skolans startsida med läsårsfilter, sortering (Skapandedatum / Namn) och kort för läsårsplaneringar
 * - Skapa, redigera, duplicera (till samma eller nytt läsår) och radera läsårsplaneringar (max 15/läsår)
 * - Behörighetsmodell: Läslösenord ger läsläge; skolans unika redigerings-PIN låser upp Redigeringsläge
 * - Brödsmulor & tydlig "Tillbaka till skolans planeringar"-knapp
 * - Horisontell Översiktsvy (ISO-8601 & 4-dagarsregeln) + Kronologisk Listvy med lodrät tema-expandering
 * - Exakt datum för genomförande, flerveckorsteman med delaktivitetsflikar samt checklista (endast i redigeringsläge)
 */

(function () {
  'use strict';

  const appState = {
    // Aktiv skola & aktiv planering (null = ej vald ännu)
    currentSchoolId: null,
    currentPlanId: null,

    // Behörighetsläge (återställs till false vid inloggning / skolbyte)
    isEditMode: false,

    // Filter & sortering på skolans startsida
    schoolAcademicYearFilter: '2026/2027',
    planSortBy: 'created_desc', // 'created_desc' | 'created_asc' | 'name_asc' | 'name_desc'
    schoolActivitySearchQuery: '',

    // Vy-tillstånd inne i en öppnad planering
    activeView: 'overview', // 'overview' | 'list'
    listCategoryFilter: 'all',
    listLabelFilter: 'all',
    planSearchQuery: '',
    expandedThemeIds: new Set(['kb-main-act-ht-2', 'gb-main-act-ht-2']),

    // Tillstånd för öppet Aktivitetskort (Modal 1)
    modalPlanId: null,
    currentModalActivityId: null,
    currentModalTermDraft: 'ht',
    isMultiActivityDraft: false,
    selectedLabelIdDraft: 'tradition',
    selectedStatusDraft: 'planned',
    activeSubIndex: 0,
    draftChecklist: [],
    draftAttachments: [],
    draftSubActivities: [],

    // Tillstånd för panelen "Nu och snart" (A1) & Skolkalender-modal (C1)
    isNowAndSoonCollapsed: false,
    calendarModalYear: '2026/2027',
    calendarDraft: null,

    // Tillstånd för filväljarmodal från Filbiblioteket (Modal 9)
    pickerSelectedEntryMap: new Map(),
    pickerSearchQuery: '',
    pickerYearFilter: 'all',

    // Tillstånd för filförhandsgranskning (Modal 8)
    currentPreviewAttachment: null,
    currentPreviewObjectUrl: null,

    // Tillstånd för Separat sökbart Filbibliotek (Steg 3)
    isFileLibraryOpen: false,
    libraryViewMode: 'folders', // 'folders' | 'list'
    libraryFolderYear: null, // null = Nivå 1 (Läsårsmappar), t.ex. '2026/2027' = Nivå 2 (Planeringsmappar)
    libraryFolderPlanId: null, // null = Nivå 1/2, planId = Nivå 3 (Filer inuti en planerings mapp)
    librarySearchQuery: '',
    libraryYearFilter: 'all',
    librarySortBy: 'date_desc', // 'date_desc' | 'date_asc' | 'name_asc' | 'name_desc'

    // Tillstånd för flytande "+"-meny (FAB) & utskriftsformat-meny i läsårsplaneringen
    isFabMenuOpen: false,
    isPrintMenuOpen: false,

    // Tillstånd för Samlad skolvy (Etapp 3, C2)
    isSchoolOverviewOpen: false,
    schoolOverviewAcademicYear: '2026/2027',
    schoolOverviewTermMode: 'ht', // 'ht' | 'vt' | 'full'
    schoolOverviewEnabledPlanIds: new Set(),
    schoolOverviewController: null,

    // Tillstånd för övriga modaler
    editingRowId: null,
    editingPlanId: null,
    duplicatingPlanId: null,
    dupDraft: null,
    dupCreatedPlanId: null,
    dupAutoSuggestedName: '',
    copyModalDraftSnapshot: null,
    copyModalSubActivities: [],
    pendingReopenActivityAfterPin: false
  };

  const els = {};

  function cacheElements() {
    // Skärmar
    els.screenLanding = document.getElementById('screen-landing');
    els.screenAuthenticated = document.getElementById('screen-authenticated');

    // Startsida ("Skolåret.se")
    els.landingLoginForm = document.getElementById('landing-login-form');
    els.selectLoginSchool = document.getElementById('select-login-school');
    els.inputLoginPassword = document.getElementById('input-login-password');
    els.loginErrorMsg = document.getElementById('login-error-msg');
    els.btnLoginSubmit = document.getElementById('btn-login-submit');
    els.landingTestCredentials = document.getElementById('landing-test-credentials');
    els.btnOpenNewSchoolModal = document.getElementById('btn-open-new-school-modal');

    // Sidhuvud & Huvudnavigering (Inloggat läge)
    els.schoolHomeTrigger = document.getElementById('school-home-trigger');
    els.schoolNameDisplay = document.getElementById('school-name-display');
    els.schoolDescDisplay = document.getElementById('school-desc-display');
    els.btnEditSchoolInfo = document.getElementById('btn-edit-school-info');

    els.schoolYearFilterWrap = document.getElementById('school-year-filter-wrap');
    els.selectSchoolAcademicYear = document.getElementById('select-school-academic-year');

    els.btnNavPlans = document.getElementById('btn-nav-plans');
    els.btnNavFileLibrary = document.getElementById('btn-nav-file-library');
    els.headerFileLibraryCount = document.getElementById('header-file-library-count');

    els.modeStatusIndicator = document.getElementById('mode-status-indicator');
    els.modeStatusText = document.getElementById('mode-status-text');
    els.btnModeToggle = document.getElementById('btn-mode-toggle');
    els.modeSwitchIcon = document.getElementById('mode-switch-icon');
    els.modeSwitchLabel = document.getElementById('mode-switch-label');
    els.btnLogoutSchool = document.getElementById('btn-logout-school');

    // Planeringskontroller i sidhuvudet (visas när en planering är öppen)
    els.plannerControlsBar = document.getElementById('planner-controls-bar');
    els.btnBackToAllPlans = document.getElementById('btn-back-to-all-plans');
    els.activePlanNamePill = document.getElementById('active-plan-name-pill');
    els.activePlanYearPill = document.getElementById('active-plan-year-pill');
    els.btnTermHt = document.getElementById('btn-term-ht');
    els.btnTermVt = document.getElementById('btn-term-vt');
    els.btnTermFull = document.getElementById('btn-term-full');
    els.termSummaryPill = document.getElementById('term-summary-pill');
    els.btnViewOverview = document.getElementById('btn-view-overview');
    els.btnViewList = document.getElementById('btn-view-list');

    // Vy A: Skolans startsida (Dashboard med läsårsplaneringar)
    els.viewSchoolDashboard = document.getElementById('view-school-dashboard');
    els.plansQuotaBadge = document.getElementById('plans-quota-badge');
    els.btnOpenSchoolOverview = document.getElementById('btn-open-school-overview');
    els.btnOpenSchoolCalendar = document.getElementById('btn-open-school-calendar');
    els.selectPlanSort = document.getElementById('select-plan-sort');
    els.btnCreatePlan = document.getElementById('btn-create-plan');
    els.btnUnlockForPlans = document.getElementById('btn-unlock-for-plans');
    els.inputSchoolActivitySearch = document.getElementById('input-school-activity-search');
    els.btnClearSchoolActivitySearch = document.getElementById('btn-clear-school-activity-search');
    els.schoolActivitySearchResults = document.getElementById('school-activity-search-results');
    els.schoolSearchResultsSummary = document.getElementById('school-search-results-summary');
    els.schoolSearchResultsList = document.getElementById('school-search-results-list');
    els.nowAndSoonContainer = document.getElementById('now-and-soon-container');
    els.plansGridContainer = document.getElementById('plans-grid-container');
    els.btnResetSeedDashboard = document.getElementById('btn-reset-seed-dashboard');

    // Vy B: Öppnad planering (Workspace)
    els.viewPlanWorkspace = document.getElementById('view-plan-workspace');
    els.inputPlanSearch = document.getElementById('input-plan-search');
    els.btnClearPlanSearch = document.getElementById('btn-clear-plan-search');
    els.planSearchHitCounter = document.getElementById('plan-search-hit-counter');
    els.planPrintMenuWrap = document.getElementById('plan-print-menu-wrap');
    els.btnPrintPlan = document.getElementById('btn-print-plan');
    els.planPrintMenu = document.getElementById('plan-print-menu');
    els.btnPrintPlanA4 = document.getElementById('btn-print-plan-a4');
    els.btnPrintPlanA3 = document.getElementById('btn-print-plan-a3');
    els.btnPreviewPlanA3 = document.getElementById('btn-preview-plan-a3');

    // Modal 14: Förhandsgranskning av A3-affisch
    els.a3PreviewModalBackdrop = document.getElementById('a3-preview-modal-backdrop');
    els.btnCloseA3Preview = document.getElementById('btn-close-a3-preview');
    els.a3PreviewStage = document.getElementById('a3-preview-stage');
    els.btnCancelA3Preview = document.getElementById('btn-cancel-a3-preview');
    els.btnPrintFromA3Preview = document.getElementById('btn-print-from-a3-preview');

    // Vy D: Samlad skolvy (C2)
    els.viewSchoolOverview = document.getElementById('view-school-overview');
    els.btnCloseSchoolOverview = document.getElementById('btn-close-school-overview');
    els.selectSoAcademicYear = document.getElementById('select-so-academic-year');
    els.btnSoTermHt = document.getElementById('btn-so-term-ht');
    els.btnSoTermVt = document.getElementById('btn-so-term-vt');
    els.btnSoTermFull = document.getElementById('btn-so-term-full');
    els.soLayersBar = document.getElementById('so-layers-bar');
    els.soSummaryBar = document.getElementById('so-summary-bar');
    els.btnSoScrollCurrentWeek = document.getElementById('btn-so-scroll-current-week');
    els.soMonthJumpPills = document.getElementById('so-month-jump-pills');
    els.btnSoScrollLeft = document.getElementById('btn-so-scroll-left');
    els.btnSoScrollRight = document.getElementById('btn-so-scroll-right');
    els.soTimelineScrollContainer = document.getElementById('so-timeline-scroll-container');
    els.soTimelineThead = document.getElementById('so-timeline-thead');
    els.soTimelineTbody = document.getElementById('so-timeline-tbody');

    // Vy C: Separat sökbart Filbibliotek (Huvudvy eller Modal-överlägg)
    els.viewFileLibrary = document.getElementById('view-file-library');
    els.libraryTotalFilesBadge = document.getElementById('library-total-files-badge');
    els.btnLibViewFolders = document.getElementById('btn-lib-view-folders');
    els.btnLibViewList = document.getElementById('btn-lib-view-list');
    els.btnCloseLibraryOverlay = document.getElementById('btn-close-library-overlay');

    els.libSectionFolders = document.getElementById('lib-section-folders');
    els.folderBreadcrumbs = document.getElementById('folder-breadcrumbs');
    els.btnFolderUp = document.getElementById('btn-folder-up');
    els.planFolderUploadBox = document.getElementById('plan-folder-upload-box');
    els.inputPlanFolderFile = document.getElementById('input-plan-folder-file');
    els.planFolderUploadTitle = document.getElementById('plan-folder-upload-title');
    els.btnPlanFolderUpload = document.getElementById('btn-plan-folder-upload');
    els.planFolderReadHint = document.getElementById('plan-folder-read-hint');
    els.btnUnlockFromLibrary = document.getElementById('btn-unlock-from-library');
    els.folderViewContainer = document.getElementById('folder-view-container');

    els.libSectionList = document.getElementById('lib-section-list');
    els.inputLibSearch = document.getElementById('input-lib-search');
    els.btnLibClearSearch = document.getElementById('btn-lib-clear-search');
    els.selectLibYear = document.getElementById('select-lib-year');
    els.selectLibSort = document.getElementById('select-lib-sort');
    els.libraryListContainer = document.getElementById('library-list-container');

    // Vy 1: Översiktsvy (Horisontell tidslinje)
    els.viewOverview = document.getElementById('view-overview');
    els.btnScrollCurrentWeek = document.getElementById('btn-scroll-current-week');
    els.monthJumpPills = document.getElementById('month-jump-pills');
    els.btnScrollLeft = document.getElementById('btn-scroll-left');
    els.btnScrollRight = document.getElementById('btn-scroll-right');
    els.timelineScrollContainer = document.getElementById('timeline-scroll-container');
    els.timelineThead = document.getElementById('timeline-thead');
    els.timelineTbody = document.getElementById('timeline-tbody');

    // Vy 2: Listvy (Kronologisk vy)
    els.viewList = document.getElementById('view-list');
    els.listViewHeading = document.getElementById('list-view-heading');
    els.listCategoryFilters = document.getElementById('list-category-filters');
    els.listLabelFilters = document.getElementById('list-label-filters');
    els.listViewContainer = document.getElementById('list-view-container');

    // Flytande plusknapp (FAB) med 3 val
    els.fabContainer = document.getElementById('fab-container');
    els.fabMenuPopup = document.getElementById('fab-menu-popup');
    els.btnCloseFabMenu = document.getElementById('btn-close-fab-menu');
    els.btnFabAddEvent = document.getElementById('btn-fab-add-event');
    els.btnFabAddRow = document.getElementById('btn-fab-add-row');
    els.btnFabUploadPlanFile = document.getElementById('btn-fab-upload-plan-file');
    els.inputFabPlanFile = document.getElementById('input-fab-plan-file');
    els.fabAddActivity = document.getElementById('fab-add-activity');

    // Modal 1: Aktivitetskort
    els.activityModalBackdrop = document.getElementById('activity-modal-backdrop');
    els.activityModal = document.getElementById('activity-modal');
    els.modalPlanContextBadge = document.getElementById('modal-plan-context-badge');
    els.btnModalOpenInPlan = document.getElementById('btn-modal-open-in-plan');
    els.modalLabelBadge = document.getElementById('modal-label-badge');
    els.modalStatusBadge = document.getElementById('modal-status-badge');
    els.modalCategoryBadge = document.getElementById('modal-category-badge');
    els.modalTypeBadge = document.getElementById('modal-type-badge');
    els.modalTermBadge = document.getElementById('modal-term-badge');
    els.btnCloseActivityModal = document.getElementById('btn-close-activity-modal');

    // Läsläge i Aktivitetskort
    els.activityReadView = document.getElementById('activity-read-view');
    els.readActivityTitle = document.getElementById('read-activity-title');
    els.readExecLabel = document.getElementById('read-exec-label');
    els.readExecutionWeek = document.getElementById('read-execution-week');
    els.readExactDateBadge = document.getElementById('read-exact-date-badge');
    els.readPlanningWeek = document.getElementById('read-planning-week');
    els.readRowName = document.getElementById('read-row-name');
    els.readResponsible = document.getElementById('read-responsible');
    els.readDescHeading = document.getElementById('read-desc-heading');
    els.readDescription = document.getElementById('read-description');
    els.readLessonsSection = document.getElementById('read-lessons-section');
    els.readLessonsText = document.getElementById('read-lessons-text');
    els.readChecklistSection = document.getElementById('read-checklist-section');
    els.readChecklistCounter = document.getElementById('read-checklist-counter');
    els.readChecklistProgressBar = document.getElementById('read-checklist-progress-bar');
    els.readChecklistList = document.getElementById('read-checklist-list');
    els.btnUnlockFromReadChecklist = document.getElementById('btn-unlock-from-read-checklist');

    els.readSubactivitiesSection = document.getElementById('read-subactivities-section');
    els.readSubactivityTabs = document.getElementById('read-subactivity-tabs');
    els.readSubStepLabel = document.getElementById('read-sub-step-label');
    els.readSubTitle = document.getElementById('read-sub-title');
    els.readSubWeekBadge = document.getElementById('read-sub-week-badge');
    els.readSubDateBadge = document.getElementById('read-sub-date-badge');
    els.readSubResponsible = document.getElementById('read-sub-responsible');
    els.readSubDescription = document.getElementById('read-sub-description');
    els.readSubChecklistSection = document.getElementById('read-sub-checklist-section');
    els.readSubChecklistHeading = document.getElementById('read-sub-checklist-heading');
    els.readSubChecklistCounter = document.getElementById('read-sub-checklist-counter');
    els.readSubChecklistProgressBar = document.getElementById('read-sub-checklist-progress-bar');
    els.readSubChecklistList = document.getElementById('read-sub-checklist-list');
    els.btnUnlockFromSubChecklist = document.getElementById('btn-unlock-from-sub-checklist');

    // Bifogade filer i Läsläge
    els.readAttachmentsSection = document.getElementById('read-attachments-section');
    els.readAttachmentsCountPill = document.getElementById('read-attachments-count-pill');
    els.readAttachmentsList = document.getElementById('read-attachments-list');
    els.readSubAttachmentsSection = document.getElementById('read-sub-attachments-section');
    els.readSubAttachmentsHeading = document.getElementById('read-sub-attachments-heading');
    els.readSubAttachmentsCount = document.getElementById('read-sub-attachments-count');
    els.readSubAttachmentsList = document.getElementById('read-sub-attachments-list');

    els.btnUnlockFromCard = document.getElementById('btn-unlock-from-card');
    els.btnPrintActivity = document.getElementById('btn-print-activity');
    els.btnReadClose = document.getElementById('btn-read-close');

    // Redigeringsläge i Aktivitetskort
    els.activityEditForm = document.getElementById('activity-edit-form');
    els.activityModalTitle = document.getElementById('activity-modal-title');
    els.createTemplateBar = document.getElementById('create-template-bar');
    els.selectActivityTemplate = document.getElementById('select-activity-template');
    els.btnOpenManageTemplates = document.getElementById('btn-open-manage-templates');
    els.chkIsMultiActivity = document.getElementById('chk-is-multi-activity');
    els.labelActTitle = document.getElementById('label-act-title');
    els.inputActTitle = document.getElementById('input-act-title');
    els.inputActLabel = document.getElementById('input-act-label');
    els.activityLabelPicker = document.getElementById('activity-label-picker');
    els.inputActStatus = document.getElementById('input-act-status');
    els.activityStatusPicker = document.getElementById('activity-status-picker');
    els.selectActRow = document.getElementById('select-act-row');
    els.labelActResponsible = document.getElementById('label-act-responsible');
    els.inputActResponsible = document.getElementById('input-act-responsible');

    els.groupActTerm = document.getElementById('group-act-term');
    els.selectActTerm = document.getElementById('select-act-term');

    els.labelExecWeekText = document.getElementById('label-exec-week-text');
    els.selectActExecWeek = document.getElementById('select-act-exec-week');
    els.groupEndWeek = document.getElementById('group-end-week');
    els.selectActEndWeek = document.getElementById('select-act-end-week');

    els.groupSingleExactDate = document.getElementById('group-single-exact-date');
    els.inputActExactDate = document.getElementById('input-act-exact-date');
    els.btnClearSingleDate = document.getElementById('btn-clear-single-date');
    els.singleWeekdayPills = document.getElementById('single-weekday-pills');

    els.selectActPlanWeek = document.getElementById('select-act-plan-week');
    els.activityCalendarWarning = document.getElementById('activity-calendar-warning');
    els.labelActDescription = document.getElementById('label-act-description');
    els.inputActDescription = document.getElementById('input-act-description');
    els.inputActLessons = document.getElementById('input-act-lessons');
    els.lessonsCompletedHint = document.getElementById('lessons-completed-hint');

    // Delaktiviteter i Redigeringsläge
    els.editSubactivitiesSection = document.getElementById('edit-subactivities-section');
    els.btnAddSubactivity = document.getElementById('btn-add-subactivity');
    els.editSubactivityTabs = document.getElementById('edit-subactivity-tabs');
    els.editSubBadgeLabel = document.getElementById('edit-sub-badge-label');
    els.btnRemoveSubactivity = document.getElementById('btn-remove-subactivity');
    els.inputSubTitle = document.getElementById('input-sub-title');
    els.inputSubResponsible = document.getElementById('input-sub-responsible');
    els.selectSubWeek = document.getElementById('select-sub-week');
    els.inputSubExactDate = document.getElementById('input-sub-exact-date');
    els.btnClearSubDate = document.getElementById('btn-clear-sub-date');
    els.subWeekdayPills = document.getElementById('sub-weekday-pills');
    els.subCalendarWarning = document.getElementById('sub-calendar-warning');
    els.inputSubDescription = document.getElementById('input-sub-description');

    // Bifoga filer i Redigeringsläge
    els.editAttachmentsSection = document.getElementById('edit-attachments-section');
    els.attachmentsHeadingText = document.getElementById('attachments-heading-text');
    els.attachmentsCounter = document.getElementById('attachments-counter');
    els.attachmentsSubtitleText = document.getElementById('attachments-subtitle-text');
    els.fileDropzone = document.getElementById('file-dropzone');
    els.inputFileUpload = document.getElementById('input-file-upload');
    els.btnSelectFiles = document.getElementById('btn-select-files');
    els.btnPickFromLibrary = document.getElementById('btn-pick-from-library');
    els.editAttachmentsList = document.getElementById('edit-attachments-list');

    // Checklista
    els.checklistSection = document.getElementById('checklist-section');
    els.checklistHeadingText = document.getElementById('checklist-heading-text');
    els.checklistCounter = document.getElementById('checklist-counter');
    els.checklistProgressBar = document.getElementById('checklist-progress-bar');
    els.checklistItemsContainer = document.getElementById('checklist-items-container');
    els.inputNewCheckText = document.getElementById('input-new-check-text');
    els.inputNewCheckAssignee = document.getElementById('input-new-check-assignee');
    els.btnAddCheckItem = document.getElementById('btn-add-check-item');

    els.btnDeleteActivity = document.getElementById('btn-delete-activity');
    els.btnOpenCopyActivity = document.getElementById('btn-open-copy-activity');
    els.btnOpenSaveTemplate = document.getElementById('btn-open-save-template');
    els.btnCancelActivity = document.getElementById('btn-cancel-activity');
    els.btnSaveActivity = document.getElementById('btn-save-activity');

    // Modal 2: PIN-kod för skolans Redigeringsläge
    els.pinModalBackdrop = document.getElementById('pin-modal-backdrop');
    els.pinForm = document.getElementById('pin-form');
    els.pinSchoolNameLabel = document.getElementById('pin-school-name-label');
    els.inputPinCode = document.getElementById('input-pin-code');
    els.pinHintBadge = document.getElementById('pin-hint-badge');
    els.pinErrorMsg = document.getElementById('pin-error-msg');
    els.btnClosePinModal = document.getElementById('btn-close-pin-modal');
    els.btnCancelPin = document.getElementById('btn-cancel-pin');

    // Modal 3: Lägg till / Redigera rad
    els.rowModalBackdrop = document.getElementById('row-modal-backdrop');
    els.rowModalTitle = document.getElementById('row-modal-title');
    els.rowForm = document.getElementById('row-form');
    els.inputRowName = document.getElementById('input-row-name');
    els.inputRowSubtitle = document.getElementById('input-row-subtitle');
    els.btnDeleteRow = document.getElementById('btn-delete-row');
    els.btnCloseRowModal = document.getElementById('btn-close-row-modal');
    els.btnCancelRow = document.getElementById('btn-cancel-row');

    // Modal 4: Redigera skolans namn & beskrivning
    els.schoolModalBackdrop = document.getElementById('school-modal-backdrop');
    els.schoolForm = document.getElementById('school-form');
    els.inputSchoolName = document.getElementById('input-school-name');
    els.inputSchoolDesc = document.getElementById('input-school-desc');
    els.btnCloseSchoolModal = document.getElementById('btn-close-school-modal');
    els.btnCancelSchool = document.getElementById('btn-cancel-school');

    // Modal 5: Skapa / Redigera läsårsplanering
    els.planModalBackdrop = document.getElementById('plan-modal-backdrop');
    els.planModalTitle = document.getElementById('plan-modal-title');
    els.planForm = document.getElementById('plan-form');
    els.inputPlanName = document.getElementById('input-plan-name');
    els.selectPlanAcademicYear = document.getElementById('select-plan-academic-year');
    els.inputPlanDesc = document.getElementById('input-plan-desc');
    els.planModalError = document.getElementById('plan-modal-error');
    els.btnClosePlanModal = document.getElementById('btn-close-plan-modal');
    els.btnCancelPlan = document.getElementById('btn-cancel-plan');
    els.btnSavePlan = document.getElementById('btn-save-plan');

    // Modal 6: Smart duplicering av läsårsplanering (B1a)
    els.duplicatePlanModalBackdrop = document.getElementById('duplicate-plan-modal-backdrop');
    els.duplicatePlanModal = document.getElementById('duplicate-plan-modal');
    els.duplicatePlanModalTitle = document.getElementById('duplicate-plan-modal-title');
    els.dupModalSubtitle = document.getElementById('dup-modal-subtitle');
    els.dupStepOptions = document.getElementById('dup-step-options');
    els.duplicatePlanForm = document.getElementById('duplicate-plan-form');
    els.inputDupPlanName = document.getElementById('input-dup-plan-name');
    els.selectDupAcademicYear = document.getElementById('select-dup-academic-year');
    els.radioDupDateShift = document.getElementById('radio-dup-date-shift');
    els.radioDupDateClear = document.getElementById('radio-dup-date-clear');
    els.chkDupResetChecklists = document.getElementById('chk-dup-reset-checklists');
    els.chkDupIncludeAttachments = document.getElementById('chk-dup-include-attachments');
    els.dupPlanError = document.getElementById('dup-plan-error');
    els.btnCloseDuplicateModal = document.getElementById('btn-close-duplicate-modal');
    els.btnCancelDuplicate = document.getElementById('btn-cancel-duplicate');
    els.btnDupNextOrSubmit = document.getElementById('btn-dup-next-or-submit');
    els.dupStepReview = document.getElementById('dup-step-review');
    els.dupReviewSummaryBar = document.getElementById('dup-review-summary-bar');
    els.dupReviewList = document.getElementById('dup-review-list');
    els.dupReviewError = document.getElementById('dup-review-error');
    els.btnDupBackToOptions = document.getElementById('btn-dup-back-to-options');
    els.btnDupConfirmCreate = document.getElementById('btn-dup-confirm-create');
    els.dupStepSummary = document.getElementById('dup-step-summary');
    els.dupResultTitle = document.getElementById('dup-result-title');
    els.dupResultSummaryText = document.getElementById('dup-result-summary-text');
    els.btnDupCloseSummary = document.getElementById('btn-dup-close-summary');
    els.btnDupOpenNewPlan = document.getElementById('btn-dup-open-new-plan');

    // Modal 7: Lägg till ny skola på startsidan
    els.newSchoolModalBackdrop = document.getElementById('new-school-modal-backdrop');
    els.newSchoolForm = document.getElementById('new-school-form');
    els.inputNewSchoolName = document.getElementById('input-new-school-name');
    els.inputNewSchoolDesc = document.getElementById('input-new-school-desc');
    els.inputNewSchoolReadPwd = document.getElementById('input-new-school-read-pwd');
    els.inputNewSchoolEditPin = document.getElementById('input-new-school-edit-pin');
    els.newSchoolError = document.getElementById('new-school-error');
    els.btnCloseNewSchoolModal = document.getElementById('btn-close-new-school-modal');
    els.btnCancelNewSchool = document.getElementById('btn-cancel-new-school');

    // Modal 8: Förhandsgranskning av bifogad fil
    els.filePreviewModalBackdrop = document.getElementById('file-preview-modal-backdrop');
    els.previewFileTypeBadge = document.getElementById('preview-file-type-badge');
    els.previewFileTitle = document.getElementById('preview-file-title');
    els.previewFileMeta = document.getElementById('preview-file-meta');
    els.btnPreviewDownload = document.getElementById('btn-preview-download');
    els.btnClosePreviewModal = document.getElementById('btn-close-preview-modal');
    els.previewStageContainer = document.getElementById('preview-stage-container');
    els.btnPreviewNewtab = document.getElementById('btn-preview-newtab');
    els.btnFooterClosePreview = document.getElementById('btn-footer-close-preview');

    // Modal 9: Hämta befintliga filer från Filbiblioteket
    els.libraryPickerModalBackdrop = document.getElementById('library-picker-modal-backdrop');
    els.btnCloseLibraryPicker = document.getElementById('btn-close-library-picker');
    els.inputPickerSearch = document.getElementById('input-picker-search');
    els.btnPickerClearSearch = document.getElementById('btn-picker-clear-search');
    els.selectPickerYear = document.getElementById('select-picker-year');
    els.libraryPickerList = document.getElementById('library-picker-list');
    els.pickerSelectedCount = document.getElementById('picker-selected-count');
    els.btnCancelLibraryPicker = document.getElementById('btn-cancel-library-picker');
    els.btnConfirmLibraryPicker = document.getElementById('btn-confirm-library-picker');

    // Modal 10: Kopiera aktivitet till annan planering (B1b)
    els.copyActivityModalBackdrop = document.getElementById('copy-activity-modal-backdrop');
    els.btnCloseCopyActivity = document.getElementById('btn-close-copy-activity');
    els.copyActivityForm = document.getElementById('copy-activity-form');
    els.copyActivityNameDisplay = document.getElementById('copy-activity-name-display');
    els.selectCopyTargetPlan = document.getElementById('select-copy-target-plan');
    els.copyPlacementSection = document.getElementById('copy-placement-section');
    els.copyYearShiftPill = document.getElementById('copy-year-shift-pill');
    els.selectCopyTargetTerm = document.getElementById('select-copy-target-term');
    els.labelCopyExecWeek = document.getElementById('label-copy-exec-week');
    els.selectCopyExecWeek = document.getElementById('select-copy-exec-week');
    els.groupCopyEndWeek = document.getElementById('group-copy-end-week');
    els.selectCopyEndWeek = document.getElementById('select-copy-end-week');
    els.selectCopyPlanWeek = document.getElementById('select-copy-plan-week');
    els.groupCopyExactDate = document.getElementById('group-copy-exact-date');
    els.inputCopyExactDate = document.getElementById('input-copy-exact-date');
    els.btnClearCopyDate = document.getElementById('btn-clear-copy-date');
    els.copyThemeSubsNote = document.getElementById('copy-theme-subs-note');
    els.copyCalendarWarning = document.getElementById('copy-calendar-warning');
    els.chkCopyResetChecklist = document.getElementById('chk-copy-reset-checklist');
    els.chkCopyIncludeAttachments = document.getElementById('chk-copy-include-attachments');
    els.copyActivityError = document.getElementById('copy-activity-error');
    els.btnCancelCopyActivity = document.getElementById('btn-cancel-copy-activity');
    els.btnConfirmCopyActivity = document.getElementById('btn-confirm-copy-activity');

    // Modal 12: Spara aktivitet som mall (B3)
    els.saveTemplateModalBackdrop = document.getElementById('save-template-modal-backdrop');
    els.btnCloseSaveTemplate = document.getElementById('btn-close-save-template');
    els.saveTemplateForm = document.getElementById('save-template-form');
    els.inputTemplateName = document.getElementById('input-template-name');
    els.saveTemplateAttachWrap = document.getElementById('save-template-attach-wrap');
    els.chkTemplateIncludeAttachments = document.getElementById('chk-template-include-attachments');
    els.saveTemplateAttachCount = document.getElementById('save-template-attach-count');
    els.saveTemplateError = document.getElementById('save-template-error');
    els.btnCancelSaveTemplate = document.getElementById('btn-cancel-save-template');
    els.btnConfirmSaveTemplate = document.getElementById('btn-confirm-save-template');

    // Modal 13: Hantera skolans aktivitetsmallar (B3)
    els.manageTemplatesModalBackdrop = document.getElementById('manage-templates-modal-backdrop');
    els.btnCloseManageTemplates = document.getElementById('btn-close-manage-templates');
    els.manageTemplatesList = document.getElementById('manage-templates-list');
    els.btnFooterCloseManageTemplates = document.getElementById('btn-footer-close-manage-templates');

    // Modal 11: Skolans läsårstider, lov & studiedagar (C1)
    els.schoolCalendarModalBackdrop = document.getElementById('school-calendar-modal-backdrop');
    els.btnCloseSchoolCalendar = document.getElementById('btn-close-school-calendar');
    els.selectCalAcademicYear = document.getElementById('select-cal-academic-year');
    els.calModePill = document.getElementById('cal-mode-pill');
    els.calReadView = document.getElementById('cal-read-view');
    els.calReadHtDates = document.getElementById('cal-read-ht-dates');
    els.calReadVtDates = document.getElementById('cal-read-vt-dates');
    els.calReadBreaksList = document.getElementById('cal-read-breaks-list');
    els.calReadStudydaysList = document.getElementById('cal-read-studydays-list');
    els.btnUnlockFromCalendar = document.getElementById('btn-unlock-from-calendar');
    els.btnCalReadClose = document.getElementById('btn-cal-read-close');
    els.calEditForm = document.getElementById('cal-edit-form');
    els.inputCalHtStart = document.getElementById('input-cal-ht-start');
    els.inputCalHtEnd = document.getElementById('input-cal-ht-end');
    els.inputCalVtStart = document.getElementById('input-cal-vt-start');
    els.inputCalVtEnd = document.getElementById('input-cal-vt-end');
    els.calEditBreaksList = document.getElementById('cal-edit-breaks-list');
    els.inputNewBreakName = document.getElementById('input-new-break-name');
    els.inputNewBreakStart = document.getElementById('input-new-break-start');
    els.inputNewBreakEnd = document.getElementById('input-new-break-end');
    els.btnAddBreak = document.getElementById('btn-add-break');
    els.calEditStudydaysList = document.getElementById('cal-edit-studydays-list');
    els.inputNewStudydayDate = document.getElementById('input-new-studyday-date');
    els.inputNewStudydayLabel = document.getElementById('input-new-studyday-label');
    els.btnAddStudyday = document.getElementById('btn-add-studyday');
    els.btnResetCalendarDefault = document.getElementById('btn-reset-calendar-default');
    els.btnCancelSchoolCalendar = document.getElementById('btn-cancel-school-calendar');
    els.btnSaveSchoolCalendar = document.getElementById('btn-save-school-calendar');

    // Utskriftsvy (A4) & Toast
    els.printSheetContainer = document.getElementById('print-sheet-container');
    els.toastContainer = document.getElementById('toast-container');
  }

  // =========================================================================
  // Initiering & Event-lyssnare
  // =========================================================================

  function init() {
    cacheElements();
    try {
      appState.isNowAndSoonCollapsed =
        window.sessionStorage.getItem('skolaret_nas_collapsed') === '1';
    } catch (_) {
      appState.isNowAndSoonCollapsed = false;
    }
    setEditMode(false, false);
    bindEvents();
    renderLandingScreen();
  }

  function bindEvents() {
    // --- Startsida ("Skolåret.se") ---
    els.selectLoginSchool.addEventListener('change', () => {
      els.loginErrorMsg.hidden = true;
    });

    els.inputLoginPassword.addEventListener('input', () => {
      els.loginErrorMsg.hidden = true;
    });

    els.landingLoginForm.addEventListener('submit', handleLandingLoginSubmit);

    els.btnOpenNewSchoolModal.addEventListener('click', openNewSchoolModal);
    els.btnCloseNewSchoolModal.addEventListener('click', closeNewSchoolModal);
    els.btnCancelNewSchool.addEventListener('click', closeNewSchoolModal);
    els.newSchoolModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.newSchoolModalBackdrop) closeNewSchoolModal();
    });
    els.newSchoolForm.addEventListener('submit', handleNewSchoolSubmit);

    // --- Huvudnavigering, Hem-knapp (skolikon + namn), Huvudflikar & Logga ut ---
    els.btnLogoutSchool.addEventListener('click', logoutToLanding);

    els.schoolHomeTrigger.addEventListener('click', () => {
      returnToSchoolDashboard();
    });

    els.btnBackToAllPlans.addEventListener('click', () => {
      returnToSchoolDashboard();
    });

    // Flik 1: [ Planeringar ]
    els.btnNavPlans.addEventListener('click', () => {
      if (appState.currentPlanId && appState.isFileLibraryOpen) {
        // Om vi är inne i en läsårsplanering och Filbiblioteket är öppet som överlägg:
        // stäng bara överlägget så att man är direkt tillbaka i planeringen på exakt samma ställe!
        closeFileLibraryOverlay();
      } else if (
        appState.isFileLibraryOpen ||
        appState.currentPlanId ||
        appState.isSchoolOverviewOpen
      ) {
        returnToSchoolDashboard();
      }
    });

    // Flik 2: [ Filbibliotek (antal) ]
    els.btnNavFileLibrary.addEventListener('click', () => {
      const activePlan = !appState.isSchoolOverviewOpen ? getActivePlan() : null;
      if (activePlan) {
        // Inifrån en öppnad läsårsplanering: öppna Filbiblioteket som rymligt överläggsfönster (modal)
        // föröppnat på den aktuella planeringens mapp utan att kasta bort användaren från planeringen!
        if (!appState.isFileLibraryOpen) {
          openFileLibrary({
            viewMode: 'folders',
            academicYear: activePlan.academicYear,
            planId: activePlan.id,
            preserveActivePlan: true
          });
        } else {
          closeFileLibraryOverlay();
        }
      } else {
        // Från skolans startsida eller samlad skolvy: visa Filbiblioteket som huvudvy
        appState.isSchoolOverviewOpen = false;
        if (appState.isFileLibraryOpen) {
          appState.libraryFolderYear = null;
          appState.libraryFolderPlanId = null;
          renderAuthenticatedApp();
        } else {
          openFileLibrary({
            viewMode: 'folders',
            academicYear: null,
            planId: null,
            preserveActivePlan: false
          });
        }
      }
    });

    // Stäng Filbibliotekets överläggsfönster (när öppnat inifrån en planering)
    els.btnCloseLibraryOverlay.addEventListener('click', closeFileLibraryOverlay);
    els.viewFileLibrary.addEventListener('click', (e) => {
      if (
        e.target === els.viewFileLibrary &&
        appState.currentPlanId &&
        appState.isFileLibraryOpen
      ) {
        closeFileLibraryOverlay();
      }
    });

    // --- Filbibliotekets kontroller (Mappvy & Listvy) ---
    els.btnLibViewFolders.addEventListener('click', () => switchLibraryViewMode('folders'));
    els.btnLibViewList.addEventListener('click', () => switchLibraryViewMode('list'));

    els.btnFolderUp.addEventListener('click', () => {
      if (appState.libraryFolderPlanId) {
        appState.libraryFolderPlanId = null;
      } else if (appState.libraryFolderYear) {
        appState.libraryFolderYear = null;
      }
      renderAuthenticatedApp();
    });

    els.btnUnlockFromLibrary.addEventListener('click', () => {
      appState.pendingReopenActivityAfterPin = false;
      openPinModal();
    });

    els.btnPlanFolderUpload.addEventListener('click', (e) => {
      e.stopPropagation();
      els.inputPlanFolderFile.click();
    });

    els.planFolderUploadBox.addEventListener('click', (e) => {
      if (e.target === els.inputPlanFolderFile) return;
      els.inputPlanFolderFile.click();
    });

    els.inputPlanFolderFile.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handlePlanFolderFilesSelected(e.target.files);
        els.inputPlanFolderFile.value = '';
      }
    });

    ['dragenter', 'dragover'].forEach((evtName) => {
      els.planFolderUploadBox.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.planFolderUploadBox.classList.add('is-dragover');
      });
    });

    ['dragleave', 'dragend'].forEach((evtName) => {
      els.planFolderUploadBox.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.planFolderUploadBox.classList.remove('is-dragover');
      });
    });

    els.planFolderUploadBox.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      els.planFolderUploadBox.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handlePlanFolderFilesSelected(e.dataTransfer.files);
      }
    });

    els.inputLibSearch.addEventListener('input', (e) => {
      appState.librarySearchQuery = e.target.value;
      els.btnLibClearSearch.hidden = !appState.librarySearchQuery;
      if (appState.currentSchoolId) {
        renderLibraryListView(getActiveSchool());
      }
    });

    els.btnLibClearSearch.addEventListener('click', () => {
      appState.librarySearchQuery = '';
      els.inputLibSearch.value = '';
      els.btnLibClearSearch.hidden = true;
      if (appState.currentSchoolId) {
        renderLibraryListView(getActiveSchool());
      }
      els.inputLibSearch.focus();
    });

    els.selectLibYear.addEventListener('change', (e) => {
      appState.libraryYearFilter = e.target.value;
      if (appState.currentSchoolId) {
        renderLibraryListView(getActiveSchool());
      }
    });

    els.selectLibSort.addEventListener('change', (e) => {
      appState.librarySortBy = e.target.value;
      if (appState.currentSchoolId) {
        renderLibraryListView(getActiveSchool());
      }
    });

    // --- Växla Läsläge / Redigeringsläge ---
    els.btnModeToggle.addEventListener('click', () => {
      if (appState.isEditMode) {
        setEditMode(false);
        showToast('Redigeringsläge stängt – nu i Läsläge.');
      } else {
        appState.pendingReopenActivityAfterPin = false;
        openPinModal();
      }
    });

    els.btnUnlockForPlans.addEventListener('click', () => {
      appState.pendingReopenActivityAfterPin = false;
      openPinModal();
    });

    // --- Skolans startsida (Filter, Sortering, Skapa planering, Redigera skolinfo) ---
    els.selectSchoolAcademicYear.addEventListener('change', (e) => {
      appState.schoolAcademicYearFilter = e.target.value;
      renderAuthenticatedApp();
    });

    els.selectPlanSort.addEventListener('change', (e) => {
      appState.planSortBy = e.target.value;
      renderAuthenticatedApp();
    });

    // Global aktivitetssökning på skolans startsida (Steg 3)
    els.inputSchoolActivitySearch.addEventListener('input', (e) => {
      appState.schoolActivitySearchQuery = e.target.value;
      els.btnClearSchoolActivitySearch.hidden = !appState.schoolActivitySearchQuery;
      const school = getActiveSchool();
      if (school) {
        renderSchoolActivitySearchResults(school);
      }
    });

    els.btnClearSchoolActivitySearch.addEventListener('click', () => {
      appState.schoolActivitySearchQuery = '';
      els.inputSchoolActivitySearch.value = '';
      els.btnClearSchoolActivitySearch.hidden = true;
      const school = getActiveSchool();
      if (school) {
        renderSchoolActivitySearchResults(school);
      }
      els.inputSchoolActivitySearch.focus();
    });

    els.btnCreatePlan.addEventListener('click', () => openPlanModal(null));
    els.btnOpenSchoolOverview.addEventListener('click', () => openSchoolOverview());
    els.btnOpenSchoolCalendar.addEventListener('click', () => openSchoolCalendarModal());

    // --- Samlad skolvy (C2) ---
    els.btnCloseSchoolOverview.addEventListener('click', () => returnToSchoolDashboard());
    els.selectSoAcademicYear.addEventListener('change', handleSchoolOverviewYearChange);
    els.btnSoTermHt.addEventListener('click', () => switchSchoolOverviewTerm('ht'));
    els.btnSoTermVt.addEventListener('click', () => switchSchoolOverviewTerm('vt'));
    els.btnSoTermFull.addEventListener('click', () => switchSchoolOverviewTerm('full'));
    els.btnSoScrollCurrentWeek.addEventListener('click', handleSchoolOverviewScrollCurrentWeek);
    els.btnSoScrollLeft.addEventListener('click', () => {
      els.soTimelineScrollContainer.scrollBy({ left: -450, behavior: 'smooth' });
    });
    els.btnSoScrollRight.addEventListener('click', () => {
      els.soTimelineScrollContainer.scrollBy({ left: 450, behavior: 'smooth' });
    });

    els.btnEditSchoolInfo.addEventListener('click', (e) => {
      e.stopPropagation();
      openSchoolModal();
    });
    els.schoolDescDisplay.addEventListener('click', () => {
      if (appState.isEditMode) openSchoolModal();
    });

    // Återställ exempeldata (diskret längst ner på skolans startsida i Redigeringsläge)
    const handleResetSeed = () => {
      if (
        window.confirm(
          'Vill du återställa alla förifyllda skolor och exempelplaneringar till ursprungsläget? Dina egna ändringar ersätts.'
        )
      ) {
        window.DataService.resetToSeedData();
        appState.expandedThemeIds = new Set(['kb-main-act-ht-2', 'gb-main-act-ht-2']);
        const currentSchoolStillExists = window.DataService.schools.getSchoolById(
          appState.currentSchoolId
        );
        if (!currentSchoolStillExists) {
          appState.currentSchoolId = 'school-karlborg';
        }
        appState.currentPlanId = null;
        appState.isFileLibraryOpen = false;
        renderLandingScreen();
        renderAuthenticatedApp();
        showToast('Förifylld exempeldata har återställts.');
      }
    };

    els.btnResetSeedDashboard.addEventListener('click', handleResetSeed);

    // --- Planering-modal (Skapa / Redigera) ---
    els.btnClosePlanModal.addEventListener('click', closePlanModal);
    els.btnCancelPlan.addEventListener('click', closePlanModal);
    els.planModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.planModalBackdrop) closePlanModal();
    });
    els.planForm.addEventListener('submit', handlePlanFormSubmit);

    // --- Duplicera planering-modal (B1a: Steg A, B & C) ---
    els.btnCloseDuplicateModal.addEventListener('click', closeDuplicatePlanModal);
    els.btnCancelDuplicate.addEventListener('click', closeDuplicatePlanModal);
    els.duplicatePlanModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.duplicatePlanModalBackdrop) closeDuplicatePlanModal();
    });
    els.selectDupAcademicYear.addEventListener('change', handleDupAcademicYearChange);
    els.duplicatePlanForm.addEventListener('submit', handleDuplicatePlanSubmit);
    els.btnDupBackToOptions.addEventListener('click', showDupOptionsStep);
    els.btnDupConfirmCreate.addEventListener('click', handleDuplicateReviewConfirm);
    els.btnDupCloseSummary.addEventListener('click', closeDuplicatePlanModal);
    els.btnDupOpenNewPlan.addEventListener('click', handleDupOpenCreatedPlan);

    // --- Terminsväljare inne i en öppnad planering (HT / VT / Hela läsåret) ---
    els.btnTermHt.addEventListener('click', () => switchTerm('ht'));
    els.btnTermVt.addEventListener('click', () => switchTerm('vt'));
    els.btnTermFull.addEventListener('click', () => switchTerm('full'));

    // --- Vy-växlare (Översiktsvy vs Listvy) ---
    els.btnViewOverview.addEventListener('click', () => switchView('overview'));
    els.btnViewList.addEventListener('click', () => switchView('list'));

    // --- Sök- och ansvarigfilter + Utskriftsval (A4 / A3 Liggande) inne i en planering ---
    els.inputPlanSearch.addEventListener('input', (e) => {
      appState.planSearchQuery = e.target.value;
      els.btnClearPlanSearch.hidden = !appState.planSearchQuery;
      const plan = getActivePlan();
      if (plan) {
        renderPlanWorkspace(plan);
      }
    });

    els.btnClearPlanSearch.addEventListener('click', () => {
      appState.planSearchQuery = '';
      els.inputPlanSearch.value = '';
      els.btnClearPlanSearch.hidden = true;
      const plan = getActivePlan();
      if (plan) {
        renderPlanWorkspace(plan);
      }
      els.inputPlanSearch.focus();
    });

    els.btnPrintPlan.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlanPrintMenu();
    });
    els.btnPrintPlanA4.addEventListener('click', () => {
      closePlanPrintMenu();
      handlePrintCurrentPlanA4();
    });
    els.btnPrintPlanA3.addEventListener('click', () => {
      closePlanPrintMenu();
      handlePrintCurrentPlanA3();
    });
    els.btnPreviewPlanA3.addEventListener('click', () => {
      closePlanPrintMenu();
      openA3PosterPreviewModal();
    });
    els.btnCloseA3Preview.addEventListener('click', closeA3PosterPreviewModal);
    els.btnCancelA3Preview.addEventListener('click', closeA3PosterPreviewModal);
    els.a3PreviewModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.a3PreviewModalBackdrop) closeA3PosterPreviewModal();
    });
    els.btnPrintFromA3Preview.addEventListener('click', () => {
      closeA3PosterPreviewModal();
      handlePrintCurrentPlanA3();
    });

    // --- Horisontell scroll-navigering & "Denna vecka"-hopp i Översiktsvy ---
    els.btnScrollCurrentWeek.addEventListener('click', scrollToCurrentWeek);
    els.btnScrollLeft.addEventListener('click', () => {
      els.timelineScrollContainer.scrollBy({ left: -450, behavior: 'smooth' });
    });
    els.btnScrollRight.addEventListener('click', () => {
      els.timelineScrollContainer.scrollBy({ left: 450, behavior: 'smooth' });
    });

    // --- Flytande "+"-knapp (FAB) med 3-valspopup i läsårsplaneringen ---
    els.fabAddActivity.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFabMenu();
    });

    els.btnCloseFabMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFabMenu();
    });

    els.btnFabAddEvent.addEventListener('click', () => {
      closeFabMenu();
      openCreateActivityModal();
    });

    els.btnFabAddRow.addEventListener('click', () => {
      closeFabMenu();
      openRowModal(null);
    });

    els.btnFabUploadPlanFile.addEventListener('click', () => {
      closeFabMenu();
      els.inputFabPlanFile.click();
    });

    els.inputFabPlanFile.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFabPlanFilesSelected(e.target.files);
        els.inputFabPlanFile.value = '';
      }
    });

    // Stäng FAB-popup & utskriftsmeny vid klick utanför
    document.addEventListener('click', (e) => {
      if (
        appState.isFabMenuOpen &&
        els.fabContainer &&
        !els.fabContainer.contains(e.target)
      ) {
        closeFabMenu();
      }
      if (
        appState.isPrintMenuOpen &&
        els.planPrintMenuWrap &&
        !els.planPrintMenuWrap.contains(e.target)
      ) {
        closePlanPrintMenu();
      }
    });

    // --- Aktivitetskort Modal ---
    els.btnCloseActivityModal.addEventListener('click', closeActivityModal);
    els.btnModalOpenInPlan.addEventListener('click', handleOpenActivityInPlanWorkspace);
    els.btnReadClose.addEventListener('click', closeActivityModal);
    els.btnPrintActivity.addEventListener('click', handlePrintActivityFromModal);
    els.btnCancelActivity.addEventListener('click', closeActivityModal);

    // Städning av A4-utskriftsvy efter utskrift (samt stöd för Ctrl+P)
    window.addEventListener('beforeprint', handleWindowBeforePrint);
    window.addEventListener('afterprint', cleanupPrintSheet);
    els.activityModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.activityModalBackdrop) closeActivityModal();
    });

    els.btnUnlockFromCard.addEventListener('click', () => {
      appState.pendingReopenActivityAfterPin = true;
      openPinModal();
    });
    els.btnUnlockFromReadChecklist.addEventListener('click', () => {
      appState.pendingReopenActivityAfterPin = true;
      openPinModal();
    });
    els.btnUnlockFromSubChecklist.addEventListener('click', () => {
      appState.pendingReopenActivityAfterPin = true;
      openPinModal();
    });

    els.chkIsMultiActivity.addEventListener('change', handleMultiActivityToggle);
    els.selectActTerm.addEventListener('change', handleModalTermSelectChange);

    els.selectActExecWeek.addEventListener('change', handleExecWeekChange);
    els.selectActEndWeek.addEventListener('change', handleEndWeekChange);
    els.inputActExactDate.addEventListener('change', handleSingleExactDateChange);
    els.btnClearSingleDate.addEventListener('click', () => {
      els.inputActExactDate.value = '';
      renderSingleWeekdayPills();
      updateActivityCalendarWarnings();
    });

    // Delaktiviteter i Redigeringsläge
    els.btnAddSubactivity.addEventListener('click', handleAddSubactivity);
    els.btnRemoveSubactivity.addEventListener('click', handleRemoveCurrentSubactivity);

    els.inputSubTitle.addEventListener('input', () => {
      syncCurrentSubactivityFromInputs();
      renderEditSubactivityTabs();
      updateChecklistHeaderForMode();
      updateAttachmentsHeaderForMode();
    });
    els.inputSubResponsible.addEventListener('input', syncCurrentSubactivityFromInputs);
    els.inputSubDescription.addEventListener('input', syncCurrentSubactivityFromInputs);

    els.selectSubWeek.addEventListener('change', handleSubWeekChange);
    els.inputSubExactDate.addEventListener('change', handleSubExactDateChange);
    els.btnClearSubDate.addEventListener('click', () => {
      els.inputSubExactDate.value = '';
      syncCurrentSubactivityFromInputs();
      renderSubWeekdayPills();
      renderEditSubactivityTabs();
      updateActivityCalendarWarnings();
    });

    els.activityEditForm.addEventListener('submit', handleSaveActivityForm);
    els.btnSaveActivity.addEventListener('click', (e) => {
      if (els.activityEditForm.reportValidity()) {
        handleSaveActivityForm(e);
      }
    });
    // Förhindra att Enter i något textfält oavsiktligt skickar in och stänger hela aktivitetsformuläret
    ['keydown', 'keypress'].forEach((evtName) => {
      els.activityEditForm.addEventListener(evtName, (e) => {
        const isEnter = e.key === 'Enter' || e.key === '\r' || e.keyCode === 13;
        if (isEnter && e.target && e.target.tagName === 'INPUT') {
          e.preventDefault();
        }
      });
    });
    els.btnDeleteActivity.addEventListener('click', handleDeleteActivity);
    els.btnOpenCopyActivity.addEventListener('click', openCopyActivityModal);
    els.btnOpenSaveTemplate.addEventListener('click', openSaveTemplateModal);
    els.selectActivityTemplate.addEventListener('change', handleActivityTemplateSelectChange);
    els.btnOpenManageTemplates.addEventListener('click', openManageTemplatesModal);

    // Filuppladdning & hämta från Filbiblioteket (Välj fil från datorn + Hämta från Filbiblioteket + Dra-och-släpp)
    els.btnSelectFiles.addEventListener('click', (e) => {
      e.stopPropagation();
      els.inputFileUpload.click();
    });

    els.btnPickFromLibrary.addEventListener('click', (e) => {
      e.stopPropagation();
      openLibraryPickerModal();
    });

    els.fileDropzone.addEventListener('click', (e) => {
      if (e.target === els.inputFileUpload || e.target.closest('button')) return;
      els.inputFileUpload.click();
    });

    els.inputFileUpload.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFilesSelected(e.target.files);
        els.inputFileUpload.value = '';
      }
    });

    ['dragenter', 'dragover'].forEach((evtName) => {
      els.fileDropzone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.fileDropzone.classList.add('is-dragover');
      });
    });

    ['dragleave', 'dragend'].forEach((evtName) => {
      els.fileDropzone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.fileDropzone.classList.remove('is-dragover');
      });
    });

    els.fileDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      els.fileDropzone.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFilesSelected(e.dataTransfer.files);
      }
    });

    // Checklista interaktioner i modalen
    els.btnAddCheckItem.addEventListener('click', handleAddChecklistItem);
    [els.inputNewCheckText, els.inputNewCheckAssignee].forEach((inputEl) => {
      inputEl.addEventListener('keydown', (e) => {
        const isEnter = e.key === 'Enter' || e.key === '\r' || e.keyCode === 13;
        if (isEnter && !e.isComposing) {
          appState.lastChecklistEnterAt = Date.now();
          e.preventDefault();
          e.stopPropagation();
          handleAddChecklistItem();
        }
      });
      inputEl.addEventListener('keypress', (e) => {
        const isEnter = e.key === 'Enter' || e.key === '\r' || e.keyCode === 13;
        if (isEnter && !e.isComposing) {
          appState.lastChecklistEnterAt = Date.now();
          e.preventDefault();
          e.stopPropagation();
        }
      });
    });

    // --- Modal 8: Förhandsgranskning av bifogad fil ---
    els.btnClosePreviewModal.addEventListener('click', closeFilePreviewModal);
    els.btnFooterClosePreview.addEventListener('click', closeFilePreviewModal);
    els.filePreviewModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.filePreviewModalBackdrop) closeFilePreviewModal();
    });
    els.btnPreviewDownload.addEventListener('click', () => {
      if (appState.currentPreviewAttachment) {
        downloadAttachment(appState.currentPreviewAttachment);
      }
    });
    els.btnPreviewNewtab.addEventListener('click', () => {
      if (appState.currentPreviewAttachment) {
        openAttachmentInNewTab(appState.currentPreviewAttachment);
      }
    });

    // --- PIN Modal ---
    els.pinForm.addEventListener('submit', handlePinSubmit);
    els.btnClosePinModal.addEventListener('click', closePinModal);
    els.btnCancelPin.addEventListener('click', closePinModal);
    els.pinModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.pinModalBackdrop) closePinModal();
    });

    // --- Rad Modal ---
    els.rowForm.addEventListener('submit', handleRowFormSubmit);
    els.btnDeleteRow.addEventListener('click', handleDeleteRow);
    els.btnCloseRowModal.addEventListener('click', closeRowModal);
    els.btnCancelRow.addEventListener('click', closeRowModal);
    els.rowModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.rowModalBackdrop) closeRowModal();
    });

    // --- Skolinfo Modal ---
    els.schoolForm.addEventListener('submit', handleSchoolFormSubmit);
    els.btnCloseSchoolModal.addEventListener('click', closeSchoolModal);
    els.btnCancelSchool.addEventListener('click', closeSchoolModal);
    els.schoolModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.schoolModalBackdrop) closeSchoolModal();
    });

    // --- Modal 9: Hämta filer från Filbiblioteket ---
    els.btnCloseLibraryPicker.addEventListener('click', closeLibraryPickerModal);
    els.btnCancelLibraryPicker.addEventListener('click', closeLibraryPickerModal);
    els.libraryPickerModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.libraryPickerModalBackdrop) closeLibraryPickerModal();
    });
    els.inputPickerSearch.addEventListener('input', (e) => {
      appState.pickerSearchQuery = e.target.value;
      els.btnPickerClearSearch.hidden = !appState.pickerSearchQuery;
      renderLibraryPickerList();
    });
    els.btnPickerClearSearch.addEventListener('click', () => {
      appState.pickerSearchQuery = '';
      els.inputPickerSearch.value = '';
      els.btnPickerClearSearch.hidden = true;
      renderLibraryPickerList();
      els.inputPickerSearch.focus();
    });
    els.selectPickerYear.addEventListener('change', (e) => {
      appState.pickerYearFilter = e.target.value;
      renderLibraryPickerList();
    });
    els.btnConfirmLibraryPicker.addEventListener('click', handleConfirmLibraryPicker);

    // --- Modal 10: Kopiera aktivitet till annan planering (B1b) ---
    els.btnCloseCopyActivity.addEventListener('click', closeCopyActivityModal);
    els.btnCancelCopyActivity.addEventListener('click', closeCopyActivityModal);
    els.copyActivityModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.copyActivityModalBackdrop) closeCopyActivityModal();
    });
    els.selectCopyTargetPlan.addEventListener('change', populateCopyPlacementForSelectedTarget);
    els.selectCopyTargetTerm.addEventListener('change', handleCopyTargetTermChange);
    els.selectCopyExecWeek.addEventListener('change', handleCopyExecWeekChange);
    els.selectCopyEndWeek.addEventListener('change', handleCopyEndWeekChange);
    els.inputCopyExactDate.addEventListener('change', handleCopyExactDateChange);
    els.btnClearCopyDate.addEventListener('click', () => {
      els.inputCopyExactDate.value = '';
      updateCopyCalendarWarning();
    });
    els.copyActivityForm.addEventListener('submit', handleCopyActivitySubmit);

    // --- Modal 12: Spara aktivitet som mall (B3) ---
    els.btnCloseSaveTemplate.addEventListener('click', closeSaveTemplateModal);
    els.btnCancelSaveTemplate.addEventListener('click', closeSaveTemplateModal);
    els.saveTemplateModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.saveTemplateModalBackdrop) closeSaveTemplateModal();
    });
    els.saveTemplateForm.addEventListener('submit', handleSaveTemplateSubmit);

    // --- Modal 13: Hantera aktivitetsmallar (B3) ---
    els.btnCloseManageTemplates.addEventListener('click', closeManageTemplatesModal);
    els.btnFooterCloseManageTemplates.addEventListener('click', closeManageTemplatesModal);
    els.manageTemplatesModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.manageTemplatesModalBackdrop) closeManageTemplatesModal();
    });

    // --- Modal 11: Skolans läsårstider, lov & studiedagar (C1) ---
    els.btnCloseSchoolCalendar.addEventListener('click', closeSchoolCalendarModal);
    els.btnCalReadClose.addEventListener('click', closeSchoolCalendarModal);
    els.btnCancelSchoolCalendar.addEventListener('click', closeSchoolCalendarModal);
    els.schoolCalendarModalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.schoolCalendarModalBackdrop) closeSchoolCalendarModal();
    });
    els.selectCalAcademicYear.addEventListener('change', (e) => {
      appState.calendarModalYear = e.target.value;
      loadSchoolCalendarModalForYear(appState.calendarModalYear);
    });
    els.btnUnlockFromCalendar.addEventListener('click', () => {
      openPinModal();
    });
    els.btnAddBreak.addEventListener('click', handleAddCalendarBreak);
    els.btnAddStudyday.addEventListener('click', handleAddCalendarStudyDay);
    els.btnResetCalendarDefault.addEventListener('click', handleResetCalendarDefault);
    els.calEditForm.addEventListener('submit', handleSaveSchoolCalendar);

    // --- Stäng modaler & menyer med Escape ---
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.filePreviewModalBackdrop.hidden) closeFilePreviewModal();
        else if (!els.a3PreviewModalBackdrop.hidden) closeA3PosterPreviewModal();
        else if (!els.saveTemplateModalBackdrop.hidden) closeSaveTemplateModal();
        else if (!els.manageTemplatesModalBackdrop.hidden) closeManageTemplatesModal();
        else if (!els.libraryPickerModalBackdrop.hidden) closeLibraryPickerModal();
        else if (!els.copyActivityModalBackdrop.hidden) closeCopyActivityModal();
        else if (!els.pinModalBackdrop.hidden) closePinModal();
        else if (!els.schoolCalendarModalBackdrop.hidden) closeSchoolCalendarModal();
        else if (!els.activityModalBackdrop.hidden) closeActivityModal();
        else if (!els.rowModalBackdrop.hidden) closeRowModal();
        else if (!els.schoolModalBackdrop.hidden) closeSchoolModal();
        else if (!els.planModalBackdrop.hidden) closePlanModal();
        else if (!els.duplicatePlanModalBackdrop.hidden) closeDuplicatePlanModal();
        else if (!els.newSchoolModalBackdrop.hidden) closeNewSchoolModal();
        else if (appState.isPrintMenuOpen) closePlanPrintMenu();
        else if (appState.isFabMenuOpen) closeFabMenu();
        else if (appState.isFileLibraryOpen && appState.currentPlanId) closeFileLibraryOverlay();
      }
    });
  }

  // =========================================================================
  // SKÄRM 1: Startsida ("Skolåret.se") & Inloggning / Ny skola
  // =========================================================================

  function renderLandingScreen(selectedSchoolIdAfterCreate = null) {
    const schools = window.DataService.schools.getAllSchools();
    const prevSelected = selectedSchoolIdAfterCreate || els.selectLoginSchool.value;

    els.selectLoginSchool.innerHTML = '';
    schools.forEach((school, idx) => {
      const opt = document.createElement('option');
      opt.value = school.id;
      opt.textContent = school.name;
      if (prevSelected ? school.id === prevSelected : idx === 0) {
        opt.selected = true;
      }
      els.selectLoginSchool.appendChild(opt);
    });

    // Rendera hjälprutan med klickbara testlösenord
    els.landingTestCredentials.innerHTML = '';
    schools.forEach((school) => {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'help-cred-item';
      itemBtn.title = `Klicka för att välja ${school.name} och fylla i läslösenordet`;
      itemBtn.innerHTML = `
        <span class="help-cred-school">${escapeHtml(school.name)}</span>
        <span class="help-cred-badges">
          <span class="help-cred-pill">Läslösenord: <strong>${escapeHtml(
            school.readPassword
          )}</strong></span>
          <span class="help-cred-pill pill-orange">Redigerings-PIN: <strong>${escapeHtml(
            school.editPin
          )}</strong></span>
        </span>
      `;
      itemBtn.addEventListener('click', () => {
        els.selectLoginSchool.value = school.id;
        els.inputLoginPassword.value = school.readPassword;
        els.loginErrorMsg.hidden = true;
        els.btnLoginSubmit.focus();
      });
      els.landingTestCredentials.appendChild(itemBtn);
    });
  }

  function handleLandingLoginSubmit(e) {
    e.preventDefault();
    const schoolId = els.selectLoginSchool.value;
    const password = els.inputLoginPassword.value;

    if (!window.DataService.auth.verifySchoolReadPassword(schoolId, password)) {
      els.loginErrorMsg.hidden = false;
      els.inputLoginPassword.select();
      return;
    }

    // Inloggning med läslösenord öppnar alltid skolan i Läsläge
    els.loginErrorMsg.hidden = true;
    appState.currentSchoolId = schoolId;
    appState.currentPlanId = null;
    appState.isFileLibraryOpen = false;
    appState.isSchoolOverviewOpen = false;
    appState.isFabMenuOpen = false;
    appState.isPrintMenuOpen = false;
    appState.libraryFolderYear = null;
    appState.libraryFolderPlanId = null;
    appState.librarySearchQuery = '';
    appState.schoolActivitySearchQuery = '';
    appState.planSearchQuery = '';
    setEditMode(false, false);

    // Välj 2026/2027 som standardfilter om skolan har planeringar där, annars 'all'
    const plans2627 = window.DataService.plans.getPlansForSchool(schoolId, {
      academicYear: '2026/2027'
    });
    appState.schoolAcademicYearFilter = plans2627.length > 0 ? '2026/2027' : 'all';
    els.selectSchoolAcademicYear.value = appState.schoolAcademicYearFilter;

    els.screenLanding.hidden = true;
    els.screenAuthenticated.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });

    renderAuthenticatedApp();
    const school = getActiveSchool();
    showToast(`Inloggad på ${school ? school.name : 'skolan'} (Läsläge).`);
  }

  function logoutToLanding() {
    closeActivityModal();
    closeSaveTemplateModal();
    closeManageTemplatesModal();
    closeCopyActivityModal();
    closePinModal();
    closeRowModal();
    closeSchoolModal();
    closePlanModal();
    closeDuplicatePlanModal();
    closeSchoolCalendarModal();
    closeA3PosterPreviewModal();
    closeFabMenu();
    closePlanPrintMenu();

    appState.currentSchoolId = null;
    appState.currentPlanId = null;
    appState.isFileLibraryOpen = false;
    appState.isSchoolOverviewOpen = false;
    appState.libraryFolderYear = null;
    appState.libraryFolderPlanId = null;
    appState.schoolActivitySearchQuery = '';
    appState.planSearchQuery = '';
    setEditMode(false, false);
    syncBodyScrollLock();

    els.inputLoginPassword.value = '';
    els.loginErrorMsg.hidden = true;
    els.screenAuthenticated.hidden = true;
    els.screenLanding.hidden = false;
    renderLandingScreen();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function returnToSchoolDashboard() {
    closeActivityModal();
    closeFabMenu();
    closePlanPrintMenu();
    appState.currentPlanId = null;
    appState.isFileLibraryOpen = false;
    appState.isSchoolOverviewOpen = false;
    renderAuthenticatedApp();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openPlanWorkspace(planId) {
    const plan = window.DataService.plans.getPlanById(planId);
    if (!plan) return;
    closeFabMenu();
    closePlanPrintMenu();
    const isSwitchingToAnotherPlan = appState.currentPlanId !== plan.id;
    appState.currentPlanId = plan.id;
    appState.isFileLibraryOpen = false;
    appState.isSchoolOverviewOpen = false;
    appState.listCategoryFilter = 'all';
    appState.listLabelFilter = 'all';
    if (isSwitchingToAnotherPlan) {
      appState.planSearchQuery = '';
    }
    if (isSwitchingToAnotherPlan && els.timelineScrollContainer) {
      els.timelineScrollContainer.scrollLeft = 0;
    }
    renderAuthenticatedApp();
    if (isSwitchingToAnotherPlan) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  // --- C2: Samlad skolvy (Planeringslager & belastningsindikator) ---

  function openSchoolOverview(academicYearOverride = null) {
    if (!appState.currentSchoolId) return;
    closeActivityModal();
    closeFabMenu();
    closePlanPrintMenu();

    const allSchoolPlans = window.DataService.plans.getPlansForSchool(
      appState.currentSchoolId,
      { academicYear: 'all', sortBy: 'created_desc' }
    );
    let targetYear =
      academicYearOverride ||
      (appState.schoolAcademicYearFilter && appState.schoolAcademicYearFilter !== 'all'
        ? appState.schoolAcademicYearFilter
        : null);

    if (!targetYear) {
      const has2627 = allSchoolPlans.some((p) => p.academicYear === '2026/2027');
      targetYear = has2627
        ? '2026/2027'
        : allSchoolPlans[0]?.academicYear || '2026/2027';
    }

    appState.schoolOverviewAcademicYear = targetYear;
    appState.schoolOverviewTermMode = 'ht';
    appState.isSchoolOverviewOpen = true;
    appState.isFileLibraryOpen = false;
    appState.currentPlanId = null;

    // Slå på alla planeringar i valt läsår som standard
    const plansInYear = window.DataService.plans.getPlansForSchool(appState.currentSchoolId, {
      academicYear: targetYear,
      sortBy: 'name_asc'
    });
    appState.schoolOverviewEnabledPlanIds = new Set(plansInYear.map((p) => p.id));

    if (els.soTimelineScrollContainer) {
      els.soTimelineScrollContainer.scrollLeft = 0;
    }

    renderAuthenticatedApp();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSchoolOverviewYearChange(e) {
    const newYear = e.target.value;
    appState.schoolOverviewAcademicYear = newYear;
    const plansInYear = window.DataService.plans.getPlansForSchool(appState.currentSchoolId, {
      academicYear: newYear,
      sortBy: 'name_asc'
    });
    appState.schoolOverviewEnabledPlanIds = new Set(plansInYear.map((p) => p.id));
    if (els.soTimelineScrollContainer) {
      els.soTimelineScrollContainer.scrollLeft = 0;
    }
    renderAuthenticatedApp();
  }

  function switchSchoolOverviewTerm(nextTermMode) {
    if (appState.schoolOverviewTermMode === nextTermMode) return;
    appState.schoolOverviewTermMode = nextTermMode;
    if (els.soTimelineScrollContainer) {
      els.soTimelineScrollContainer.scrollLeft = 0;
    }
    renderAuthenticatedApp();
  }

  function handleSchoolOverviewScrollCurrentWeek() {
    if (!appState.schoolOverviewController) return;
    const res = appState.schoolOverviewController.scrollToCurrentWeek();
    if (res && res.found) {
      showToast(`Visar innevarande vecka (V. ${res.curInfo.weekNumber}).`);
    } else if (res && res.curInfo) {
      showToast(
        `Innevarande vecka (V. ${res.curInfo.weekNumber}, ${res.curInfo.isoYear}) ingår inte i den visade perioden.`
      );
    }
  }

  function openActivityFromSchoolOverview(planId, activityId, subIndex = 0) {
    if (!planId || !activityId) return;
    openActivityModal(activityId, subIndex || 0, planId);
  }

  function renderSchoolOverviewView(school) {
    if (!window.SchoolOverview || !els.viewSchoolOverview) return;

    const allSchoolPlans = window.DataService.plans.getPlansForSchool(school.id, {
      academicYear: 'all'
    });
    allSchoolPlans.forEach((p) => {
      if (p.academicYear) {
        ensureAcademicYearOptionExists(els.selectSoAcademicYear, p.academicYear);
      }
    });
    ensureAcademicYearOptionExists(
      els.selectSoAcademicYear,
      appState.schoolOverviewAcademicYear
    );
    els.selectSoAcademicYear.value = appState.schoolOverviewAcademicYear;

    const mode = appState.schoolOverviewTermMode || 'ht';
    els.btnSoTermHt.classList.toggle('active', mode === 'ht');
    els.btnSoTermVt.classList.toggle('active', mode === 'vt');
    els.btnSoTermFull.classList.toggle('active', mode === 'full');

    const plansInYear = window.DataService.plans.getPlansForSchool(school.id, {
      academicYear: appState.schoolOverviewAcademicYear,
      sortBy: 'name_asc'
    });

    appState.schoolOverviewController = window.SchoolOverview.renderSchoolOverview(
      {
        layersBar: els.soLayersBar,
        summaryBar: els.soSummaryBar,
        monthJumpPills: els.soMonthJumpPills,
        scrollContainer: els.soTimelineScrollContainer,
        thead: els.soTimelineThead,
        tbody: els.soTimelineTbody
      },
      {
        schoolId: school.id,
        academicYear: appState.schoolOverviewAcademicYear,
        termMode: mode,
        plans: plansInYear,
        enabledPlanIds: appState.schoolOverviewEnabledPlanIds,
        dataService: window.DataService,
        dateUtils: window.DateUtils,
        schoolCalendar: window.SchoolCalendar,
        onTogglePlan: (planId, isChecked) => {
          if (isChecked) {
            appState.schoolOverviewEnabledPlanIds.add(planId);
          } else {
            appState.schoolOverviewEnabledPlanIds.delete(planId);
          }
          renderSchoolOverviewView(school);
        },
        onToggleAllPlans: (enableAll) => {
          appState.schoolOverviewEnabledPlanIds = enableAll
            ? new Set(plansInYear.map((p) => p.id))
            : new Set();
          renderSchoolOverviewView(school);
        },
        onOpenActivity: (planId, activityId, subIdx) => {
          openActivityFromSchoolOverview(planId, activityId, subIdx);
        }
      }
    );
  }

  // --- C3b: Popover-meny för utskriftsformat (A4 vs A3 Liggande) ---

  function togglePlanPrintMenu() {
    if (!els.planPrintMenu || !els.btnPrintPlan) return;
    appState.isPrintMenuOpen = !appState.isPrintMenuOpen;
    els.planPrintMenu.hidden = !appState.isPrintMenuOpen;
    els.btnPrintPlan.setAttribute('aria-expanded', String(appState.isPrintMenuOpen));
  }

  function closePlanPrintMenu() {
    appState.isPrintMenuOpen = false;
    if (els.planPrintMenu) {
      els.planPrintMenu.hidden = true;
    }
    if (els.btnPrintPlan) {
      els.btnPrintPlan.setAttribute('aria-expanded', 'false');
    }
  }

  /**
   * Öppnar Filbiblioteket:
   * - Om man är inne i en läsårsplanering (`preserveActivePlan: true` eller `appState.currentPlanId !== null`)
   *   öppnas Filbiblioteket som ett rymligt modal-överlägg ovanpå planeringen utan att kasta ut användaren.
   * - Om man är på skolans startsida visas Filbiblioteket som huvudvy.
   */
  function openFileLibrary(options = {}) {
    closeActivityModal();
    closeFabMenu();
    appState.isFileLibraryOpen = true;

    const shouldPreservePlan =
      options.preserveActivePlan !== undefined
        ? Boolean(options.preserveActivePlan)
        : Boolean(appState.currentPlanId);

    if (!shouldPreservePlan) {
      appState.currentPlanId = null;
    }

    if (options.viewMode) {
      appState.libraryViewMode = options.viewMode;
    }
    if (options.academicYear !== undefined) {
      appState.libraryFolderYear = options.academicYear;
    }
    if (options.planId !== undefined) {
      appState.libraryFolderPlanId = options.planId;
    }
    renderAuthenticatedApp();
    if (!shouldPreservePlan) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /**
   * Stänger Filbibliotekets överläggsfönster när man befinner sig inne i en läsårsplanering
   * så att man återgår till exakt samma plats och scrollposition i planeringen.
   */
  function closeFileLibraryOverlay() {
    if (!appState.isFileLibraryOpen) return;
    appState.isFileLibraryOpen = false;
    els.viewFileLibrary.hidden = true;
    els.viewFileLibrary.classList.remove('is-overlay-mode');
    if (els.btnCloseLibraryOverlay) {
      els.btnCloseLibraryOverlay.hidden = true;
    }
    if (els.btnNavPlans) {
      els.btnNavPlans.classList.add('active');
    }
    if (els.btnNavFileLibrary) {
      els.btnNavFileLibrary.classList.remove('active');
    }
    syncBodyScrollLock();
  }

  /**
   * Låser bakgrundssidans scrollning när Filbiblioteket är öppet som överlägg (is-overlay-mode)
   * eller när någon annan modaldialog visas.
   */
  function syncBodyScrollLock() {
    const hasOverlayLibrary = Boolean(
      appState.isFileLibraryOpen &&
        appState.currentPlanId &&
        els.viewFileLibrary &&
        !els.viewFileLibrary.hidden &&
        els.viewFileLibrary.classList.contains('is-overlay-mode')
    );
    const hasOpenModal = Boolean(
      (els.activityModalBackdrop && !els.activityModalBackdrop.hidden) ||
        (els.libraryPickerModalBackdrop && !els.libraryPickerModalBackdrop.hidden) ||
        (els.copyActivityModalBackdrop && !els.copyActivityModalBackdrop.hidden) ||
        (els.saveTemplateModalBackdrop && !els.saveTemplateModalBackdrop.hidden) ||
        (els.manageTemplatesModalBackdrop && !els.manageTemplatesModalBackdrop.hidden) ||
        (els.filePreviewModalBackdrop && !els.filePreviewModalBackdrop.hidden) ||
        (els.pinModalBackdrop && !els.pinModalBackdrop.hidden) ||
        (els.rowModalBackdrop && !els.rowModalBackdrop.hidden) ||
        (els.schoolModalBackdrop && !els.schoolModalBackdrop.hidden) ||
        (els.planModalBackdrop && !els.planModalBackdrop.hidden) ||
        (els.duplicatePlanModalBackdrop && !els.duplicatePlanModalBackdrop.hidden) ||
        (els.newSchoolModalBackdrop && !els.newSchoolModalBackdrop.hidden) ||
        (els.schoolCalendarModalBackdrop && !els.schoolCalendarModalBackdrop.hidden) ||
        (els.a3PreviewModalBackdrop && !els.a3PreviewModalBackdrop.hidden)
    );
    document.body.classList.toggle('is-overlay-locked', hasOverlayLibrary || hasOpenModal);
  }

  // --- Flytande "+"-knapp (FAB) med 3-valsmeny ---

  function toggleFabMenu() {
    if (!appState.isEditMode || !appState.currentPlanId) return;
    appState.isFabMenuOpen = !appState.isFabMenuOpen;
    if (els.fabMenuPopup) {
      els.fabMenuPopup.hidden = !appState.isFabMenuOpen;
    }
    if (els.fabAddActivity) {
      els.fabAddActivity.setAttribute('aria-expanded', String(appState.isFabMenuOpen));
    }
  }

  function closeFabMenu() {
    appState.isFabMenuOpen = false;
    if (els.fabMenuPopup) {
      els.fabMenuPopup.hidden = true;
    }
    if (els.fabAddActivity) {
      els.fabAddActivity.setAttribute('aria-expanded', 'false');
    }
  }

  async function handleFabPlanFilesSelected(fileList) {
    if (
      !appState.isEditMode ||
      !appState.currentPlanId ||
      !fileList ||
      fileList.length === 0
    ) {
      return;
    }

    try {
      const uploaded = await window.DataService.files.readFilesFromInput(fileList);
      if (uploaded.length === 0) return;

      window.DataService.plans.addAttachmentsToPlan(
        appState.currentPlanId,
        uploaded
      );

      renderAuthenticatedApp();
      const plan = getActivePlan();
      const planName = plan ? plan.name : 'läsårsplaneringen';
      showToast(
        uploaded.length === 1
          ? `Filen "${uploaded[0].name}" sparades i mappen för "${planName}" i Filbiblioteket!`
          : `${uploaded.length} filer sparades i mappen för "${planName}" i Filbiblioteket!`
      );
    } catch (err) {
      console.error('Kunde inte ladda upp fil till läsårsplaneringen:', err);
      showToast('Kunde inte läsa in filen. Försök igen.');
    }
  }

  // --- Modal 7: Lägg till ny skola på startsidan ---

  function openNewSchoolModal() {
    els.inputNewSchoolName.value = '';
    els.inputNewSchoolDesc.value = '';
    els.inputNewSchoolReadPwd.value = '';
    els.inputNewSchoolEditPin.value = '';
    els.newSchoolError.hidden = true;
    els.newSchoolModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => els.inputNewSchoolName.focus(), 50);
  }

  function closeNewSchoolModal() {
    els.newSchoolModalBackdrop.hidden = true;
    els.newSchoolError.hidden = true;
    syncBodyScrollLock();
  }

  function handleNewSchoolSubmit(e) {
    e.preventDefault();
    const result = window.DataService.schools.createSchool({
      name: els.inputNewSchoolName.value,
      description: els.inputNewSchoolDesc.value,
      readPassword: els.inputNewSchoolReadPwd.value,
      editPin: els.inputNewSchoolEditPin.value
    });

    if (!result.ok) {
      els.newSchoolError.textContent = result.error;
      els.newSchoolError.hidden = false;
      return;
    }

    closeNewSchoolModal();
    renderLandingScreen(result.school.id);
    els.inputLoginPassword.value = result.school.readPassword;
    els.loginErrorMsg.hidden = true;
    showToast(`Skolan "${result.school.name}" har skapats! Klicka på "Öppna skola".`);
  }

  // =========================================================================
  // Behörighet & Lägen (Läsläge vs Redigeringsläge per skola)
  // =========================================================================

  function getActiveSchool() {
    if (!appState.currentSchoolId) return null;
    return window.DataService.schools.getSchoolById(appState.currentSchoolId);
  }

  function getActivePlan() {
    if (!appState.currentPlanId) return null;
    return window.DataService.plans.getPlanById(appState.currentPlanId);
  }

  function getModalPlanId() {
    return appState.modalPlanId || appState.currentPlanId || null;
  }

  function getModalPlan() {
    const planId = getModalPlanId();
    if (!planId) return null;
    return window.DataService.plans.getPlanById(planId);
  }

  /**
   * Beräknar kalenderåret automatiskt utifrån planeringens läsår (t.ex. "2026/2027"):
   * - Hösttermin ('ht') är alltid startåret (2026)
   * - Vårtermin ('vt') är alltid slutåret (2027)
   */
  function getCalendarYearForPlan(plan, termOverride = null) {
    if (!plan) return 2026;
    const term = termOverride || plan.selectedTerm || 'ht';
    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(
      plan.academicYear,
      2026
    );
    return term === 'vt' ? vtYear : htYear;
  }

  function setEditMode(enabled, shouldRender = true) {
    appState.isEditMode = Boolean(enabled);
    if (!appState.isEditMode) {
      closeFabMenu();
    }
    document.body.classList.toggle('mode-edit', appState.isEditMode);
    document.body.classList.toggle('mode-read', !appState.isEditMode);

    if (els.btnModeToggle) {
      els.btnModeToggle.setAttribute('aria-pressed', String(appState.isEditMode));
    }

    if (appState.isEditMode) {
      els.modeStatusIndicator.className = 'status-indicator status-edit';
      els.modeStatusText.textContent = 'Redigeringsläge';
      els.modeSwitchIcon.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
        </svg>
      `;
    } else {
      els.modeStatusIndicator.className = 'status-indicator status-read';
      els.modeStatusText.textContent = 'Läsläge';
      els.modeSwitchIcon.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
        </svg>
      `;
    }

    if (shouldRender && appState.currentSchoolId) {
      renderAuthenticatedApp();

      // Om ett aktivitetskort redan är öppet, uppdatera dess vy direkt (behåll aktiv flik & modalPlanId)
      if (!els.activityModalBackdrop.hidden && appState.currentModalActivityId) {
        openActivityModal(
          appState.currentModalActivityId,
          appState.activeSubIndex,
          appState.modalPlanId
        );
      }

      // Om Läsårstider & lov-modalen är öppen, växla den direkt mellan läs- och redigeringsläge
      if (els.schoolCalendarModalBackdrop && !els.schoolCalendarModalBackdrop.hidden) {
        loadSchoolCalendarModalForYear(appState.calendarModalYear);
      }
    }
  }

  function openPinModal() {
    const school = getActiveSchool();
    if (!school) return;

    els.pinSchoolNameLabel.textContent = school.name;
    els.pinHintBadge.innerHTML = `Test-PIN för ${escapeHtml(
      school.name
    )}: <strong>${escapeHtml(school.editPin)}</strong>`;
    els.inputPinCode.value = '';
    els.pinErrorMsg.hidden = true;
    els.pinModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => els.inputPinCode.focus(), 50);
  }

  function closePinModal() {
    els.pinModalBackdrop.hidden = true;
    els.pinErrorMsg.hidden = true;
    syncBodyScrollLock();
  }

  function handlePinSubmit(e) {
    e.preventDefault();
    if (!appState.currentSchoolId) return;
    const enteredPin = els.inputPinCode.value;

    if (window.DataService.auth.verifySchoolEditPin(appState.currentSchoolId, enteredPin)) {
      closePinModal();
      setEditMode(true, true);
      showToast('Redigeringsläge upplåst!');
    } else {
      els.pinErrorMsg.hidden = false;
      els.inputPinCode.select();
    }
  }

  // =========================================================================
  // Huvudrendering för Inloggat läge (Skolans startsida vs Öppnad planering)
  // =========================================================================

  function renderAuthenticatedApp() {
    const school = getActiveSchool();
    if (!school) {
      logoutToLanding();
      return;
    }

    // Uppdatera gemensam skol-header
    els.schoolNameDisplay.textContent = school.name;
    els.schoolDescDisplay.textContent = school.description || '';

    // Uppdatera filräknare och aktiv flik på huvudflikarna [ Planeringar ] [ Filbibliotek (antal) ]
    const allSchoolFiles = window.DataService.files.getAllFilesForSchool(school.id);
    const totalFilesCount = allSchoolFiles.length;
    if (els.headerFileLibraryCount) {
      els.headerFileLibraryCount.textContent = `(${totalFilesCount})`;
    }
    if (els.btnNavPlans) {
      els.btnNavPlans.classList.toggle('active', !appState.isFileLibraryOpen);
    }
    if (els.btnNavFileLibrary) {
      els.btnNavFileLibrary.classList.toggle('active', appState.isFileLibraryOpen);
    }

    if (appState.isSchoolOverviewOpen && !appState.isFileLibraryOpen) {
      // === VY D: SAMLAD SKOLVY (Planeringslager & belastningsindikator – C2) ===
      closeFabMenu();
      closePlanPrintMenu();
      els.schoolYearFilterWrap.hidden = true;
      els.plannerControlsBar.hidden = true;
      els.viewSchoolDashboard.hidden = true;
      els.viewPlanWorkspace.hidden = true;
      els.viewFileLibrary.hidden = true;
      els.viewFileLibrary.classList.remove('is-overlay-mode');
      if (els.btnCloseLibraryOverlay) {
        els.btnCloseLibraryOverlay.hidden = true;
      }
      if (els.viewSchoolOverview) {
        els.viewSchoolOverview.hidden = false;
      }
      renderSchoolOverviewView(school);
      syncBodyScrollLock();
      return;
    }

    if (els.viewSchoolOverview) {
      els.viewSchoolOverview.hidden = true;
    }

    const activePlan = getActivePlan();

    if (activePlan) {
      // === VY B: ÖPPNAD PLANERING (med eventuellt Filbibliotek som rymligt modal-överlägg ovanpå) ===
      els.schoolYearFilterWrap.hidden = true;
      els.plannerControlsBar.hidden = false;

      els.viewSchoolDashboard.hidden = true;
      els.viewPlanWorkspace.hidden = false;

      renderPlanWorkspace(activePlan);

      if (appState.isFileLibraryOpen) {
        els.viewFileLibrary.hidden = false;
        els.viewFileLibrary.classList.add('is-overlay-mode');
        if (els.btnCloseLibraryOverlay) {
          els.btnCloseLibraryOverlay.hidden = false;
        }
        renderFileLibrary(school, allSchoolFiles);
      } else {
        els.viewFileLibrary.hidden = true;
        els.viewFileLibrary.classList.remove('is-overlay-mode');
        if (els.btnCloseLibraryOverlay) {
          els.btnCloseLibraryOverlay.hidden = true;
        }
      }
      syncBodyScrollLock();
      return;
    }

    // Vi befinner oss INTE inne i en öppnad planering -> stäng ev. FAB-meny och overlay-läge
    closeFabMenu();
    els.plannerControlsBar.hidden = true;
    els.viewPlanWorkspace.hidden = true;
    els.viewFileLibrary.classList.remove('is-overlay-mode');
    if (els.btnCloseLibraryOverlay) {
      els.btnCloseLibraryOverlay.hidden = true;
    }

    if (appState.isFileLibraryOpen) {
      // === VY C: SEPARAT SÖKBART FILBIBLIOTEK (Huvudvy från skolans startsida) ===
      els.schoolYearFilterWrap.hidden = true;
      els.viewSchoolDashboard.hidden = true;
      els.viewFileLibrary.hidden = false;
      renderFileLibrary(school, allSchoolFiles);
    } else {
      // === VY A: SKOLANS STARTSIDA (Läsårsplaneringar) ===
      els.schoolYearFilterWrap.hidden = false;
      els.viewSchoolDashboard.hidden = false;
      els.viewFileLibrary.hidden = true;
      renderSchoolDashboard(school);
    }
    syncBodyScrollLock();
  }

  // =========================================================================
  // VY A: Skolans startsida & Hantering av läsårsplaneringar
  // =========================================================================

  function renderSchoolDashboard(school) {
    const yearFilter = appState.schoolAcademicYearFilter || 'all';
    const sortBy = appState.planSortBy || 'created_desc';

    ensureAcademicYearOptionExists(els.selectSchoolAcademicYear, yearFilter);
    els.selectSchoolAcademicYear.value = yearFilter;
    els.selectPlanSort.value = sortBy;

    if (els.inputSchoolActivitySearch) {
      els.inputSchoolActivitySearch.value = appState.schoolActivitySearchQuery || '';
    }
    if (els.btnClearSchoolActivitySearch) {
      els.btnClearSchoolActivitySearch.hidden = !appState.schoolActivitySearchQuery;
    }
    renderSchoolActivitySearchResults(school);

    // Rendera den kompakta, hopfällbara panelen "Nu och snart" över alla skolans planeringar (Etapp 1, A1)
    if (els.nowAndSoonContainer && window.NowAndSoon) {
      window.NowAndSoon.renderNowAndSoonPanel(els.nowAndSoonContainer, {
        schoolId: school.id,
        dataService: window.DataService,
        dateUtils: window.DateUtils,
        isCollapsed: appState.isNowAndSoonCollapsed,
        onToggleCollapse: (nextCollapsed) => {
          appState.isNowAndSoonCollapsed = Boolean(nextCollapsed);
          try {
            window.sessionStorage.setItem(
              'skolaret_nas_collapsed',
              appState.isNowAndSoonCollapsed ? '1' : '0'
            );
          } catch (_) {}
          renderSchoolDashboard(school);
        },
        onOpenActivity: (item) => {
          openActivityFromDashboardSearch({
            planId: item.planId,
            activityId: item.activityId,
            term: item.term,
            isMultiActivity: item.isMultiActivity,
            subActivityIndex: 0
          });
        }
      });
    }

    const plans = window.DataService.plans.getPlansForSchool(school.id, {
      academicYear: yearFilter,
      sortBy
    });

    const maxPlans = window.DataService.MAX_PLANS_PER_ACADEMIC_YEAR || 15;
    if (yearFilter === 'all') {
      els.plansQuotaBadge.textContent = `${plans.length} planeringar totalt (max ${maxPlans} per läsår)`;
      els.plansQuotaBadge.classList.remove('quota-limit-reached');
    } else {
      const countForYear = window.DataService.plans.countPlansForAcademicYear(
        school.id,
        yearFilter
      );
      els.plansQuotaBadge.textContent = `${countForYear} av ${maxPlans} planeringar (${yearFilter})`;
      els.plansQuotaBadge.classList.toggle('quota-limit-reached', countForYear >= maxPlans);
    }

    els.plansGridContainer.innerHTML = '';

    if (plans.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'empty-state-box';
      emptyBox.style.gridColumn = '1 / -1';
      const yearLabel = yearFilter === 'all' ? 'detta urval' : `läsåret ${yearFilter}`;
      emptyBox.innerHTML = `
        <p style="font-weight: 800; font-size: 1.18rem; margin: 0 0 0.4rem 0; color: var(--text-black);">
          Inga läsårsplaneringar hittades för ${escapeHtml(yearLabel)}
        </p>
        <p style="margin: 0 0 1.1rem 0; font-size: 0.96rem;">
          ${
            appState.isEditMode
              ? 'Klicka på "Skapa ny läsårsplanering" för att starta ett nytt årshjul med raderna "Att genomföra" och "Planera".'
              : 'Byt läsår i väljaren ovan eller lås upp Redigeringsläge för att skapa en ny läsårsplanering.'
          }
        </p>
      `;

      if (appState.isEditMode) {
        const createBtn = document.createElement('button');
        createBtn.type = 'button';
        createBtn.className = 'btn btn-primary-orange';
        createBtn.textContent = '+ Skapa ny läsårsplanering';
        createBtn.addEventListener('click', () => openPlanModal(null));
        emptyBox.appendChild(createBtn);
      }

      els.plansGridContainer.appendChild(emptyBox);
      return;
    }

    plans.forEach((plan) => {
      const card = document.createElement('article');
      card.className = 'plan-card';

      const totalActivities = Array.isArray(plan.activities) ? plan.activities.length : 0;
      const htCount = (plan.activities || []).filter((a) => a.term === 'ht').length;
      const vtCount = (plan.activities || []).filter((a) => a.term === 'vt').length;
      const totalPlanFiles = window.DataService.files.getTotalAttachmentCountForPlan(plan);
      const createdDateText = window.DateUtils.formatSwedishDate(plan.createdAt);

      card.innerHTML = `
        <div class="plan-card-top">
          <div class="plan-card-badges">
            <span class="plan-card-year-badge">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              Läsår ${escapeHtml(plan.academicYear)}
            </span>
            <span class="plan-card-count-badge">
              ${totalActivities} ${totalActivities === 1 ? 'aktivitet' : 'aktiviteter'} (HT: ${htCount}, VT: ${vtCount})
            </span>
          </div>

          <h3 class="plan-card-title" data-action="open-plan" style="cursor:pointer;">
            ${escapeHtml(plan.name)}
          </h3>
          <p class="plan-card-desc">
            ${escapeHtml(plan.description || 'Ingen beskrivning angiven.')}
          </p>
        </div>

        <div>
          <div class="plan-card-meta">
            <span>Skapad: <strong>${escapeHtml(createdDateText)}</strong></span>
            <span>Filer i planeringen: <strong>${totalPlanFiles} st</strong></span>
          </div>

          <div class="plan-card-footer" style="margin-top: 0.85rem;">
            <div style="display: inline-flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
              <button type="button" class="btn btn-primary-blue" data-action="open-plan">
                <span>Öppna planering</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </button>
              <button
                type="button"
                class="btn btn-secondary-outline btn-sm"
                data-action="open-plan-files"
                title="Öppna denna planerings mapp i Filbiblioteket"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                </svg>
                <span>Filer (${totalPlanFiles})</span>
              </button>
            </div>

            <div class="plan-card-edit-actions edit-only">
              <button
                type="button"
                class="btn btn-secondary-blue btn-sm"
                data-action="edit-plan"
                title="Redigera planeringens namn, läsår eller beskrivning"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
                <span>Redigera</span>
              </button>

              <button
                type="button"
                class="btn btn-secondary-orange btn-sm"
                data-action="duplicate-plan"
                title="Duplicera hela läsårsplaneringen till samma eller nytt läsår"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
                <span>Duplicera</span>
              </button>

              <button
                type="button"
                class="btn btn-danger-ghost btn-sm"
                data-action="delete-plan"
                title="Ta bort denna läsårsplanering"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
                <span>Ta bort</span>
              </button>
            </div>
          </div>
        </div>
      `;

      card.addEventListener('click', (e) => {
        const actionEl = e.target.closest('[data-action]');
        if (!actionEl) return;
        const action = actionEl.getAttribute('data-action');

        if (action === 'open-plan') {
          openPlanWorkspace(plan.id);
        } else if (action === 'open-plan-files') {
          e.stopPropagation();
          openFileLibrary({
            viewMode: 'folders',
            academicYear: plan.academicYear,
            planId: plan.id
          });
        } else if (action === 'edit-plan') {
          e.stopPropagation();
          openPlanModal(plan.id);
        } else if (action === 'duplicate-plan') {
          e.stopPropagation();
          openDuplicatePlanModal(plan.id);
        } else if (action === 'delete-plan') {
          e.stopPropagation();
          handleDeletePlan(plan);
        }
      });

      els.plansGridContainer.appendChild(card);
    });
  }

  /**
   * Renderar live-sökträffar för aktiviteter och teman direkt på skolans startsida (Steg 3).
   */
  function renderSchoolActivitySearchResults(school) {
    if (!els.schoolActivitySearchResults || !els.schoolSearchResultsList) return;
    const rawQuery = String(appState.schoolActivitySearchQuery || '').trim();
    if (!rawQuery || !school) {
      els.schoolActivitySearchResults.hidden = true;
      els.schoolSearchResultsList.innerHTML = '';
      return;
    }

    const yearFilter = appState.schoolAcademicYearFilter || 'all';
    const hits = window.DataService.activities.searchActivitiesForSchool(school.id, {
      query: rawQuery,
      academicYear: yearFilter
    });

    const yearScopeText =
      yearFilter === 'all' ? 'alla läsår' : `läsåret ${yearFilter}`;
    if (els.schoolSearchResultsSummary) {
      els.schoolSearchResultsSummary.textContent = `${hits.length} ${
        hits.length === 1 ? 'träff' : 'träffar'
      } för "${rawQuery}" i ${yearScopeText}`;
    }

    els.schoolSearchResultsList.innerHTML = '';

    if (hits.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'school-search-empty-state';
      emptyEl.innerHTML = `
        <strong>Inga aktiviteter matchade "${escapeHtml(rawQuery)}" i ${escapeHtml(
        yearScopeText
      )}.</strong>
        <div style="margin-top: 0.25rem;">
          ${
            yearFilter !== 'all'
              ? 'Tips: Välj "Alla läsår" uppe i sidhuvudet för att söka i samtliga läsårsplaneringar.'
              : 'Prova ett annat sökord för rubrik, beskrivning, delaktivitet eller ansvarig.'
          }
        </div>
      `;
      els.schoolSearchResultsList.appendChild(emptyEl);
      els.schoolActivitySearchResults.hidden = false;
      return;
    }

    hits.forEach((hit) => {
      const labelMeta = getLabelMeta(hit.labelId);
      const termName =
        hit.term === 'vt'
          ? `Vårtermin ${hit.calendarYear}`
          : `Hösttermin ${hit.calendarYear}`;
      const weekLabel =
        hit.isMultiActivity && hit.endWeek > hit.executionWeek
          ? `V. ${hit.executionWeek}–${hit.endWeek}`
          : `V. ${hit.executionWeek}`;

      const subBadgeHtml =
        hit.matchedViaSubActivity && hit.matchedSubTitle
          ? `<span class="search-hit-sub-badge" title="Sökträffen kom från delaktiviteten">
               ↳ Delaktivitet: ${escapeHtml(hit.matchedSubTitle)} (V. ${escapeHtml(
              hit.matchedSubWeek || hit.executionWeek
            )})
             </span>`
          : hit.isMultiActivity
          ? `<span class="search-hit-sub-badge">Tema • ${hit.subActivityCount} delaktiviteter</span>`
          : '';

      const hitBtn = document.createElement('button');
      hitBtn.type = 'button';
      hitBtn.className = `dashboard-search-hit-card label-theme-${labelMeta.id}`;
      hitBtn.innerHTML = `
        <div class="search-hit-main">
          <div class="search-hit-title-row">
            <span class="search-hit-title">${escapeHtml(hit.activityTitle)}</span>
            <span class="activity-label-pill label-theme-${labelMeta.id}">${escapeHtml(
        labelMeta.name
      )}</span>
            ${subBadgeHtml}
          </div>
          <div class="search-hit-meta-row">
            <span class="search-hit-meta-pill">📋 ${escapeHtml(hit.planName)}</span>
            <span>•</span>
            <span>Läsår ${escapeHtml(hit.academicYear)}</span>
            <span>•</span>
            <span>${escapeHtml(termName)}</span>
            <span>•</span>
            <span class="search-hit-meta-pill">🗓️ ${escapeHtml(weekLabel)}</span>
            <span>•</span>
            <span>👤 Ansvarig: <strong>${escapeHtml(hit.responsible)}</strong></span>
          </div>
        </div>
        <span class="search-hit-action-indicator">Öppna aktivitet →</span>
      `;

      hitBtn.addEventListener('click', () => {
        openActivityFromDashboardSearch(hit);
      });

      els.schoolSearchResultsList.appendChild(hitBtn);
    });

    els.schoolActivitySearchResults.hidden = false;
  }

  /**
   * Öppnar aktivitetskortet (Modal 1) direkt ovanpå skolans startsida (från "Nu och snart"
   * eller startsidans sökfält) utan att lämna startsidan. Användaren kan vid behov klicka
   * på "Öppna i årsplaneringen →" inuti kortet för att hoppa in i planeringen.
   */
  function openActivityFromDashboardSearch(hit) {
    if (!hit || !hit.planId || !hit.activityId) return;
    const plan = window.DataService.plans.getPlanById(hit.planId);
    if (!plan) return;

    closeFabMenu();
    openActivityModal(hit.activityId, hit.subActivityIndex || 0, plan.id);
  }

  /**
   * Öppnar rätt läsårsplanering (och växlar till aktivitetens termin samt scrollar till
   * rätt vecka) när användaren klickar på "Öppna i årsplaneringen →" i ett aktivitetskort
   * som öppnats ovanpå skolans startsida eller Samlad skolvy.
   */
  function handleOpenActivityInPlanWorkspace() {
    const planId = getModalPlanId();
    const activityId = appState.currentModalActivityId;
    if (!planId) return;

    const plan = window.DataService.plans.getPlanById(planId);
    if (!plan) return;

    const activity = activityId
      ? window.DataService.activities.getActivityById(planId, activityId)
      : null;

    closeActivityModal();

    if (
      activity &&
      activity.term &&
      plan.selectedTerm !== 'full' &&
      activity.term !== plan.selectedTerm
    ) {
      const { htYear, vtYear } = window.DateUtils.parseAcademicYear(
        plan.academicYear,
        plan.selectedYear || 2026
      );
      window.DataService.plans.updatePlan(plan.id, {
        selectedTerm: activity.term,
        selectedYear: activity.term === 'vt' ? vtYear : htYear
      });
    }

    if (activity && activity.isMultiActivity) {
      appState.expandedThemeIds.add(activity.id);
    }

    openPlanWorkspace(plan.id);

    // Scrolla smidigt till rätt veckokolumn i översiktsvyn
    if (activity && els.timelineThead && els.timelineScrollContainer) {
      const actTerm = activity.term === 'vt' ? 'vt' : 'ht';
      const targetCol = els.timelineThead.querySelector(
        `th[data-week-key="${actTerm}-${activity.executionWeek}"]`
      );
      if (targetCol) {
        const stickyWidth = 230;
        const offsetLeft = targetCol.offsetLeft - stickyWidth - 24;
        els.timelineScrollContainer.scrollTo({
          left: Math.max(0, offsetLeft),
          behavior: 'smooth'
        });
      }
    }
  }

  // --- Modal 5: Skapa / Redigera läsårsplanering ---

  function openPlanModal(planId = null) {
    if (!appState.isEditMode) {
      openPinModal();
      return;
    }

    appState.editingPlanId = planId;
    els.planModalError.hidden = true;

    if (planId) {
      const plan = window.DataService.plans.getPlanById(planId);
      if (!plan) return;
      els.planModalTitle.textContent = 'Redigera läsårsplanering';
      els.btnSavePlan.textContent = 'Spara ändringar';
      els.inputPlanName.value = plan.name;
      ensureAcademicYearOptionExists(els.selectPlanAcademicYear, plan.academicYear);
      els.selectPlanAcademicYear.value = plan.academicYear;
      els.inputPlanDesc.value = plan.description || '';
    } else {
      els.planModalTitle.textContent = 'Skapa ny läsårsplanering';
      els.btnSavePlan.textContent = 'Skapa planering';
      els.inputPlanName.value = '';
      const defaultYear =
        appState.schoolAcademicYearFilter && appState.schoolAcademicYearFilter !== 'all'
          ? appState.schoolAcademicYearFilter
          : '2026/2027';
      ensureAcademicYearOptionExists(els.selectPlanAcademicYear, defaultYear);
      els.selectPlanAcademicYear.value = defaultYear;
      els.inputPlanDesc.value = '';
    }

    els.planModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => els.inputPlanName.focus(), 50);
  }

  function closePlanModal() {
    els.planModalBackdrop.hidden = true;
    els.planModalError.hidden = true;
    appState.editingPlanId = null;
    syncBodyScrollLock();
  }

  function handlePlanFormSubmit(e) {
    e.preventDefault();
    if (!appState.isEditMode || !appState.currentSchoolId) return;

    const name = els.inputPlanName.value.trim();
    const academicYear = els.selectPlanAcademicYear.value;
    const description = els.inputPlanDesc.value.trim();

    if (appState.editingPlanId) {
      const { htYear, vtYear } = window.DateUtils.parseAcademicYear(academicYear, 2026);
      const existingPlan = window.DataService.plans.getPlanById(appState.editingPlanId);
      const updatedYear =
        existingPlan && existingPlan.selectedTerm === 'vt' ? vtYear : htYear;

      const res = window.DataService.plans.updatePlan(appState.editingPlanId, {
        name,
        academicYear,
        description,
        selectedYear: updatedYear
      });

      if (!res.ok) {
        els.planModalError.textContent = res.error;
        els.planModalError.hidden = false;
        return;
      }

      closePlanModal();
      renderAuthenticatedApp();
      showToast('Läsårsplaneringen har uppdaterats.');
    } else {
      const res = window.DataService.plans.createPlan(appState.currentSchoolId, {
        name,
        academicYear,
        description
      });

      if (!res.ok) {
        els.planModalError.textContent = res.error;
        els.planModalError.hidden = false;
        return;
      }

      // Om filtret var satt på ett annat läsår, växla till den nya planeringens läsår så att den syns direkt
      if (
        appState.schoolAcademicYearFilter !== 'all' &&
        appState.schoolAcademicYearFilter !== academicYear
      ) {
        appState.schoolAcademicYearFilter = academicYear;
      }

      closePlanModal();
      renderAuthenticatedApp();
      showToast(`Planeringen "${res.plan.name}" har skapats!`);
    }
  }

  // --- Modal 6: Smart duplicering av läsårsplanering (B1a – Steg A, B & C) ---

  function computeNextAcademicYear(academicYear) {
    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(academicYear, 2026);
    return `${htYear + 1}/${vtYear + 1}`;
  }

  function suggestDuplicatedPlanName(sourcePlan, targetAcademicYear) {
    if (!sourcePlan) return '';
    if (targetAcademicYear === sourcePlan.academicYear) {
      return `${sourcePlan.name} (Kopia)`;
    }
    if (sourcePlan.name.includes(sourcePlan.academicYear)) {
      return sourcePlan.name.replace(sourcePlan.academicYear, targetAcademicYear);
    }
    return sourcePlan.name;
  }

  function shiftIsoDateToWeekSameWeekday(isoDateStr, targetWeekObj) {
    if (!isoDateStr || !targetWeekObj || !targetWeekObj.mondayISO) return '';
    const srcDate = window.DateUtils.parseISODateString(isoDateStr);
    const targetMon = window.DateUtils.parseISODateString(targetWeekObj.mondayISO);
    if (!srcDate || !targetMon) return '';
    const day = srcDate.getDay();
    const weekdayIdx = day === 0 ? 6 : day - 1;
    const d = new Date(targetMon.getTime());
    d.setDate(d.getDate() + weekdayIdx);
    return window.DateUtils.formatISODate(d);
  }

  function updateDuplicateStepAButtonLabel() {
    const sourcePlan = appState.duplicatingPlanId
      ? window.DataService.plans.getPlanById(appState.duplicatingPlanId)
      : null;
    if (!sourcePlan || !els.btnDupNextOrSubmit) return;
    const targetYear = els.selectDupAcademicYear.value;
    const isDifferentYear = targetYear !== sourcePlan.academicYear;
    els.btnDupNextOrSubmit.textContent = isDifferentYear
      ? 'Granska datum & veckor →'
      : 'Duplicera planering';
  }

  function handleDupAcademicYearChange() {
    const sourcePlan = appState.duplicatingPlanId
      ? window.DataService.plans.getPlanById(appState.duplicatingPlanId)
      : null;
    if (!sourcePlan) return;

    const targetYear = els.selectDupAcademicYear.value;
    const currentInput = els.inputDupPlanName.value.trim();
    if (!currentInput || currentInput === appState.dupAutoSuggestedName) {
      const nextSuggested = suggestDuplicatedPlanName(sourcePlan, targetYear);
      els.inputDupPlanName.value = nextSuggested;
      appState.dupAutoSuggestedName = nextSuggested;
    }

    els.dupPlanError.hidden = true;
    updateDuplicateStepAButtonLabel();
  }

  function showDupOptionsStep() {
    els.dupStepOptions.hidden = false;
    els.dupStepReview.hidden = true;
    els.dupStepSummary.hidden = true;
    els.duplicatePlanModal?.classList.remove('is-review-step');
    els.duplicatePlanModalTitle.textContent = 'Duplicera läsårsplanering';
    const sourcePlan = appState.duplicatingPlanId
      ? window.DataService.plans.getPlanById(appState.duplicatingPlanId)
      : null;
    els.dupModalSubtitle.textContent = sourcePlan
      ? `Källa: "${sourcePlan.name}" (${sourcePlan.academicYear}) • ${(sourcePlan.activities || []).length} aktiviteter`
      : 'Kopiera hela planeringen med rader, aktiviteter, checklistor och bilagor.';
    updateDuplicateStepAButtonLabel();
  }

  function openDuplicatePlanModal(planId) {
    if (!appState.isEditMode) {
      openPinModal();
      return;
    }

    const sourcePlan = window.DataService.plans.getPlanById(planId);
    if (!sourcePlan) return;

    appState.duplicatingPlanId = planId;
    appState.dupDraft = null;
    appState.dupCreatedPlanId = null;
    els.dupPlanError.hidden = true;
    if (els.dupReviewError) els.dupReviewError.hidden = true;

    // Föreslå automatiskt nästa läsår (t.ex. 2026/2027 -> 2027/2028) så att årsskiftet går med ett klick
    const suggestedYear = computeNextAcademicYear(sourcePlan.academicYear);
    ensureAcademicYearOptionExists(els.selectDupAcademicYear, sourcePlan.academicYear);
    ensureAcademicYearOptionExists(els.selectDupAcademicYear, suggestedYear);
    els.selectDupAcademicYear.value = suggestedYear;

    const suggestedName = suggestDuplicatedPlanName(sourcePlan, suggestedYear);
    els.inputDupPlanName.value = suggestedName;
    appState.dupAutoSuggestedName = suggestedName;

    if (els.radioDupDateShift) els.radioDupDateShift.checked = true;
    if (els.chkDupResetChecklists) els.chkDupResetChecklists.checked = true;
    if (els.chkDupIncludeAttachments) els.chkDupIncludeAttachments.checked = true;

    showDupOptionsStep();

    els.duplicatePlanModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => {
      els.inputDupPlanName.focus();
      els.inputDupPlanName.select();
    }, 50);
  }

  function closeDuplicatePlanModal() {
    els.duplicatePlanModalBackdrop.hidden = true;
    els.duplicatePlanModal?.classList.remove('is-review-step');
    els.dupPlanError.hidden = true;
    if (els.dupReviewError) els.dupReviewError.hidden = true;
    appState.duplicatingPlanId = null;
    appState.dupDraft = null;
    appState.dupCreatedPlanId = null;
    syncBodyScrollLock();
  }

  function getSelectedDupDateMode() {
    return els.radioDupDateClear && els.radioDupDateClear.checked ? 'clear' : 'shift';
  }

  function buildDupSummaryText(summary) {
    const total = Number(summary?.totalActivities) || 0;
    const shifted = Number(summary?.shiftedDatesCount) || 0;
    const conflicts = Number(summary?.conflictCount) || 0;
    const parts = [
      `${total} ${total === 1 ? 'aktivitet kopierad' : 'aktiviteter kopierade'}`
    ];
    if (shifted > 0) {
      parts.push(`${shifted} ${shifted === 1 ? 'datum flyttat' : 'datum flyttade'}`);
    }
    if (conflicts > 0) {
      parts.push(
        `${conflicts} ${conflicts === 1 ? 'krock att ha koll på' : 'krockar att ha koll på'}`
      );
    }
    return parts.join(' • ');
  }

  function showDupSummaryStep(createdPlan, summary) {
    appState.dupCreatedPlanId = createdPlan.id;
    els.dupStepOptions.hidden = true;
    els.dupStepReview.hidden = true;
    els.dupStepSummary.hidden = false;
    els.duplicatePlanModal?.classList.remove('is-review-step');
    els.duplicatePlanModalTitle.textContent = 'Planeringen har skapats';
    els.dupModalSubtitle.textContent = `Läsår ${createdPlan.academicYear} • ${createdPlan.name}`;
    els.dupResultTitle.textContent = `"${createdPlan.name}" (${createdPlan.academicYear}) är klar!`;
    els.dupResultSummaryText.textContent = buildDupSummaryText(summary);
  }

  function handleDupOpenCreatedPlan() {
    const createdId = appState.dupCreatedPlanId;
    closeDuplicatePlanModal();
    if (createdId) {
      openPlanWorkspace(createdId);
    }
  }

  function renderDupReviewSummaryBar() {
    const draft = appState.dupDraft;
    if (!draft || !els.dupReviewSummaryBar) return;
    const stats = draft.stats || { totalActivities: 0, shiftedDatesCount: 0, conflictCount: 0 };
    const conflictPillHtml =
      stats.conflictCount > 0
        ? `<span class="dup-stat-pill is-conflict">⚠️ ${stats.conflictCount} ${
            stats.conflictCount === 1 ? 'krock att granska' : 'krockar att granska'
          }</span>`
        : `<span class="dup-stat-pill is-ok">✓ Inga lov- eller helgkrockar</span>`;

    els.dupReviewSummaryBar.innerHTML = `
      <div class="dup-review-stats-pills">
        <span class="dup-stat-pill is-blue">Mål-läsår: ${escapeHtml(draft.targetAcademicYear)}</span>
        <span class="dup-stat-pill">${stats.totalActivities} aktiviteter</span>
        <span class="dup-stat-pill">${stats.shiftedDatesCount} flyttade datum</span>
        ${conflictPillHtml}
      </div>
    `;
  }

  function renderDupConflictBadgesHtml(conflicts, notes = []) {
    const badges = [];
    (conflicts || []).forEach((c) => {
      badges.push(
        `<span class="dup-conflict-badge" title="${escapeHtml(c.message)}">⚠️ ${escapeHtml(
          c.shortLabel
        )}</span>`
      );
    });
    (notes || []).forEach((n) => {
      if (n) {
        badges.push(`<span class="dup-fallback-badge">ℹ️ ${escapeHtml(n)}</span>`);
      }
    });
    return badges.join('');
  }

  function renderDuplicateReviewStep() {
    const draft = appState.dupDraft;
    if (!draft || !els.dupReviewList) return;

    els.dupStepOptions.hidden = true;
    els.dupStepReview.hidden = false;
    els.dupStepSummary.hidden = true;
    els.duplicatePlanModal?.classList.add('is-review-step');
    els.duplicatePlanModalTitle.textContent = 'Granska datum & veckor';
    els.dupModalSubtitle.textContent = `"${draft.newName}" • Mål-läsår ${draft.targetAcademicYear}`;
    if (els.dupReviewError) els.dupReviewError.hidden = true;

    renderDupReviewSummaryBar();

    const htCtx = window.DuplicationHelper.getTargetTermContext(
      draft.schoolId,
      draft.targetAcademicYear,
      'ht'
    );
    const vtCtx = window.DuplicationHelper.getTargetTermContext(
      draft.schoolId,
      draft.targetAcademicYear,
      'vt'
    );

    els.dupReviewList.innerHTML = '';

    if (!draft.items || draft.items.length === 0) {
      els.dupReviewList.innerHTML =
        '<div class="checklist-empty-msg">Planeringen innehåller inga aktiviteter ännu. Klicka på "Bekräfta & skapa planering" för att skapa en tom kopia med samma rader.</div>';
      return;
    }

    let lastRenderedTerm = null;

    draft.items.forEach((item, idx) => {
      const termCtx = item.term === 'vt' ? vtCtx : htCtx;
      const weeks = termCtx.weeks || [];

      if (item.term !== lastRenderedTerm) {
        lastRenderedTerm = item.term;
        const termHeading = document.createElement('div');
        termHeading.className = 'dup-review-term-header';
        termHeading.textContent =
          item.term === 'vt'
            ? `Vårtermin ${termCtx.calendarYear}`
            : `Hösttermin ${termCtx.calendarYear}`;
        els.dupReviewList.appendChild(termHeading);
      }

      const labelMeta = getLabelMeta(item.labelId);
      const itemHasConflict =
        (item.conflicts && item.conflicts.length > 0) ||
        (item.subItems || []).some((s) => s.conflicts && s.conflicts.length > 0);

      const rowEl = document.createElement('div');
      rowEl.className = `dup-review-row label-theme-${labelMeta.id}${
        itemHasConflict ? ' has-conflict' : ''
      }`;

      const origWeekText =
        item.isMultiActivity && item.originalEndWeek > item.originalExecutionWeek
          ? `Tidigare: V. ${item.originalExecutionWeek}–${item.originalEndWeek}`
          : `Tidigare: V. ${item.originalExecutionWeek}${
              item.originalExactDate
                ? ` (${window.DateUtils.formatExactDateShort(item.originalExactDate)})`
                : ''
            }`;

      const mainRow = document.createElement('div');
      mainRow.className = 'dup-review-row-main';

      const infoCol = document.createElement('div');
      infoCol.className = 'dup-review-info';
      infoCol.innerHTML = `
        <div class="dup-review-title-line">
          <span class="dup-review-title">${escapeHtml(item.title)}</span>
          <span class="activity-label-pill label-theme-${labelMeta.id}">${escapeHtml(
        labelMeta.name
      )}</span>
          ${item.isMultiActivity ? '<span class="badge badge-neutral">Tema</span>' : ''}
        </div>
        <span class="dup-review-orig-meta">${escapeHtml(origWeekText)}</span>
      `;

      const controlsCol = document.createElement('div');
      controlsCol.className = 'dup-review-controls';

      const weekSelect = document.createElement('select');
      weekSelect.className = 'form-select dup-week-select';
      weekSelect.setAttribute('aria-label', `Vecka för ${item.title}`);
      weeks.forEach((w) => {
        const opt = document.createElement('option');
        opt.value = String(w.weekNumber);
        const brkTag = w.calendarMeta?.isBreakWeek ? ` (${w.calendarMeta.breakNames[0]})` : '';
        opt.textContent = `V. ${w.weekNumber}${brkTag}`;
        if (w.weekNumber === Number(item.executionWeek)) opt.selected = true;
        weekSelect.appendChild(opt);
      });
      controlsCol.appendChild(weekSelect);

      let endWeekSelect = null;
      let dateInput = null;
      let clearDateBtn = null;

      if (item.isMultiActivity) {
        const dashSpan = document.createElement('span');
        dashSpan.textContent = '–';
        dashSpan.style.fontWeight = '700';
        controlsCol.appendChild(dashSpan);

        endWeekSelect = document.createElement('select');
        endWeekSelect.className = 'form-select dup-week-select';
        endWeekSelect.setAttribute('aria-label', `Slutvecka för ${item.title}`);
        weeks.forEach((w) => {
          if (w.weekNumber >= item.executionWeek) {
            const opt = document.createElement('option');
            opt.value = String(w.weekNumber);
            opt.textContent = `V. ${w.weekNumber}`;
            if (w.weekNumber === Number(item.endWeek)) opt.selected = true;
            endWeekSelect.appendChild(opt);
          }
        });
        controlsCol.appendChild(endWeekSelect);
      } else {
        const dateWrap = document.createElement('div');
        dateWrap.className = 'dup-date-control-wrap';

        dateInput = document.createElement('input');
        dateInput.type = 'date';
        dateInput.className = 'form-input dup-date-input';
        dateInput.value = item.exactDate || '';
        dateInput.setAttribute('aria-label', `Exakt datum för ${item.title}`);
        if (weeks.length > 0) {
          dateInput.min = weeks[0].mondayISO;
          dateInput.max = weeks[weeks.length - 1].sundayISO;
        }

        clearDateBtn = document.createElement('button');
        clearDateBtn.type = 'button';
        clearDateBtn.className = 'btn-clear-date dup-clear-date-btn';
        clearDateBtn.textContent = 'Rensa';
        clearDateBtn.title = 'Töm exakt datum (behåll veckan)';
        clearDateBtn.hidden = !item.exactDate;

        dateWrap.appendChild(dateInput);
        dateWrap.appendChild(clearDateBtn);
        controlsCol.appendChild(dateWrap);
      }

      mainRow.appendChild(infoCol);
      mainRow.appendChild(controlsCol);
      rowEl.appendChild(mainRow);

      const badgesEl = document.createElement('div');
      badgesEl.className = 'dup-badges-row';
      const initialBadgesHtml = renderDupConflictBadgesHtml(item.conflicts, item.notes);
      badgesEl.innerHTML = initialBadgesHtml;
      badgesEl.hidden = !initialBadgesHtml;
      rowEl.appendChild(badgesEl);

      const updateRowVisuals = () => {
        window.DuplicationHelper.refreshDraftItemConflicts(draft, idx);
        const updatedHtml = renderDupConflictBadgesHtml(item.conflicts, item.notes);
        badgesEl.innerHTML = updatedHtml;
        badgesEl.hidden = !updatedHtml;
        const stillHasConflict =
          (item.conflicts && item.conflicts.length > 0) ||
          (item.subItems || []).some((s) => s.conflicts && s.conflicts.length > 0);
        rowEl.classList.toggle('has-conflict', stillHasConflict);
        renderDupReviewSummaryBar();
      };

      weekSelect.addEventListener('change', () => {
        const newWeekNum = Number(weekSelect.value);
        item.executionWeek = newWeekNum;
        if (item.isMultiActivity) {
          if (item.endWeek < newWeekNum) item.endWeek = newWeekNum;
          window.DuplicationHelper.refreshDraftItemConflicts(draft, idx);
          renderDuplicateReviewStep();
          return;
        }
        if (item.exactDate) {
          const targetWObj = weeks.find((w) => w.weekNumber === newWeekNum);
          const movedIso = shiftIsoDateToWeekSameWeekday(item.exactDate, targetWObj);
          if (movedIso) {
            item.exactDate = movedIso;
            item.dateWasShifted = movedIso !== item.originalExactDate;
            if (dateInput) dateInput.value = movedIso;
            if (clearDateBtn) clearDateBtn.hidden = false;
          }
        }
        updateRowVisuals();
      });

      if (endWeekSelect) {
        endWeekSelect.addEventListener('change', () => {
          item.endWeek = Math.max(item.executionWeek, Number(endWeekSelect.value));
          window.DuplicationHelper.refreshDraftItemConflicts(draft, idx);
          renderDuplicateReviewStep();
        });
      }

      if (dateInput) {
        dateInput.addEventListener('change', () => {
          const newIso = dateInput.value;
          item.exactDate = newIso;
          item.dateWasShifted = Boolean(newIso && newIso !== item.originalExactDate);
          if (clearDateBtn) clearDateBtn.hidden = !newIso;
          if (newIso) {
            const info = window.DateUtils.getWeekInfoFromISODate(newIso);
            if (info && weeks.some((w) => w.weekNumber === info.weekNumber)) {
              item.executionWeek = info.weekNumber;
              weekSelect.value = String(info.weekNumber);
            }
          }
          updateRowVisuals();
        });
      }

      if (clearDateBtn) {
        clearDateBtn.addEventListener('click', () => {
          item.exactDate = '';
          item.dateWasShifted = false;
          if (dateInput) dateInput.value = '';
          clearDateBtn.hidden = true;
          updateRowVisuals();
        });
      }

      // Delaktiviteter under temat (visas så att deras datum & krockar kan kontrolleras och ändras direkt)
      if (item.isMultiActivity && Array.isArray(item.subItems) && item.subItems.length > 0) {
        const subsWrap = document.createElement('div');
        subsWrap.className = 'dup-review-subs';

        item.subItems.forEach((sub) => {
          const subRow = document.createElement('div');
          subRow.className = `dup-review-sub-row${
            sub.conflicts && sub.conflicts.length > 0 ? ' has-conflict' : ''
          }`;

          const subTop = document.createElement('div');
          subTop.className = 'dup-review-sub-top';

          const subTitleSpan = document.createElement('span');
          subTitleSpan.className = 'dup-review-sub-title';
          subTitleSpan.textContent = `↳ ${sub.title}`;

          const subControls = document.createElement('div');
          subControls.className = 'dup-review-controls';

          const subWeekSel = document.createElement('select');
          subWeekSel.className = 'form-select dup-week-select';
          weeks
            .filter((w) => w.weekNumber >= item.executionWeek && w.weekNumber <= item.endWeek)
            .forEach((w) => {
              const opt = document.createElement('option');
              opt.value = String(w.weekNumber);
              opt.textContent = `V. ${w.weekNumber}`;
              if (w.weekNumber === Number(sub.week)) opt.selected = true;
              subWeekSel.appendChild(opt);
            });

          const subDateInput = document.createElement('input');
          subDateInput.type = 'date';
          subDateInput.className = 'form-input dup-date-input';
          subDateInput.value = sub.exactDate || '';
          const spanWeeks = weeks.filter(
            (w) => w.weekNumber >= item.executionWeek && w.weekNumber <= item.endWeek
          );
          if (spanWeeks.length > 0) {
            subDateInput.min = spanWeeks[0].mondayISO;
            subDateInput.max = spanWeeks[spanWeeks.length - 1].sundayISO;
          }

          const subClearBtn = document.createElement('button');
          subClearBtn.type = 'button';
          subClearBtn.className = 'btn-clear-date dup-clear-date-btn';
          subClearBtn.textContent = 'Rensa';
          subClearBtn.hidden = !sub.exactDate;

          subControls.appendChild(subWeekSel);
          subControls.appendChild(subDateInput);
          subControls.appendChild(subClearBtn);

          subTop.appendChild(subTitleSpan);
          subTop.appendChild(subControls);
          subRow.appendChild(subTop);

          const subBadgesEl = document.createElement('div');
          subBadgesEl.className = 'dup-badges-row';
          const subInitHtml = renderDupConflictBadgesHtml(
            sub.conflicts,
            sub.note ? [sub.note] : []
          );
          subBadgesEl.innerHTML = subInitHtml;
          subBadgesEl.hidden = !subInitHtml;
          subRow.appendChild(subBadgesEl);

          const updateSubVisuals = () => {
            window.DuplicationHelper.refreshDraftItemConflicts(draft, idx);
            const sHtml = renderDupConflictBadgesHtml(
              sub.conflicts,
              sub.note ? [sub.note] : []
            );
            subBadgesEl.innerHTML = sHtml;
            subBadgesEl.hidden = !sHtml;
            subRow.classList.toggle('has-conflict', Boolean(sub.conflicts && sub.conflicts.length > 0));
            const parentHasConflict =
              (item.conflicts && item.conflicts.length > 0) ||
              item.subItems.some((s) => s.conflicts && s.conflicts.length > 0);
            rowEl.classList.toggle('has-conflict', parentHasConflict);
            renderDupReviewSummaryBar();
          };

          subWeekSel.addEventListener('change', () => {
            const newSubW = Number(subWeekSel.value);
            sub.week = newSubW;
            if (sub.exactDate) {
              const targetWObj = weeks.find((w) => w.weekNumber === newSubW);
              const moved = shiftIsoDateToWeekSameWeekday(sub.exactDate, targetWObj);
              if (moved) {
                sub.exactDate = moved;
                sub.dateWasShifted = moved !== sub.originalExactDate;
                subDateInput.value = moved;
                subClearBtn.hidden = false;
              }
            }
            updateSubVisuals();
          });

          subDateInput.addEventListener('change', () => {
            const val = subDateInput.value;
            sub.exactDate = val;
            sub.dateWasShifted = Boolean(val && val !== sub.originalExactDate);
            subClearBtn.hidden = !val;
            if (val) {
              const info = window.DateUtils.getWeekInfoFromISODate(val);
              if (
                info &&
                info.weekNumber >= item.executionWeek &&
                info.weekNumber <= item.endWeek
              ) {
                sub.week = info.weekNumber;
                subWeekSel.value = String(info.weekNumber);
              }
            }
            updateSubVisuals();
          });

          subClearBtn.addEventListener('click', () => {
            sub.exactDate = '';
            sub.dateWasShifted = false;
            subDateInput.value = '';
            subClearBtn.hidden = true;
            updateSubVisuals();
          });

          subsWrap.appendChild(subRow);
        });

        rowEl.appendChild(subsWrap);
      }

      els.dupReviewList.appendChild(rowEl);
    });
  }

  async function executeDuplicatePlan({
    sourcePlanId,
    newName,
    targetAcademicYear,
    dateMode,
    resetChecklists,
    includeAttachments,
    reviewedActivities = null,
    triggerBtn = null,
    errorEl = els.dupPlanError
  }) {
    const prevBtnText = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = 'Skapar planering...';
    }

    try {
      const res = await window.DataService.plans.duplicatePlan(sourcePlanId, {
        newName,
        targetAcademicYear,
        dateMode,
        resetChecklists,
        includeAttachments,
        reviewedActivities
      });

      if (!res.ok) {
        if (errorEl) {
          errorEl.textContent = res.error;
          errorEl.hidden = false;
        }
        return;
      }

      if (
        appState.schoolAcademicYearFilter !== 'all' &&
        appState.schoolAcademicYearFilter !== targetAcademicYear
      ) {
        appState.schoolAcademicYearFilter = targetAcademicYear;
      }

      renderAuthenticatedApp();
      showDupSummaryStep(res.plan, res.summary);
      showToast(`Planeringen "${res.plan.name}" skapades för ${targetAcademicYear}!`);
    } catch (err) {
      console.error('Fel vid duplicering av läsårsplanering:', err);
      if (errorEl) {
        errorEl.textContent = 'Ett oväntat fel uppstod vid dupliceringen.';
        errorEl.hidden = false;
      }
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = prevBtnText;
      }
    }
  }

  async function handleDuplicatePlanSubmit(e) {
    e.preventDefault();
    if (!appState.isEditMode || !appState.duplicatingPlanId) return;

    const sourcePlan = window.DataService.plans.getPlanById(appState.duplicatingPlanId);
    if (!sourcePlan) return;

    const newName = els.inputDupPlanName.value.trim();
    const targetAcademicYear = els.selectDupAcademicYear.value;
    const dateMode = getSelectedDupDateMode();
    const resetChecklists = Boolean(els.chkDupResetChecklists?.checked);
    const includeAttachments = Boolean(els.chkDupIncludeAttachments?.checked);

    if (!newName) {
      els.dupPlanError.textContent = 'Ange ett namn på den nya planeringen.';
      els.dupPlanError.hidden = false;
      return;
    }

    // Förhandskontrollera maxtak 15 planeringar per läsår innan Steg B
    const countInTargetYear = window.DataService.plans.countPlansForAcademicYear(
      sourcePlan.schoolId,
      targetAcademicYear
    );
    if (countInTargetYear >= window.DataService.MAX_PLANS_PER_ACADEMIC_YEAR) {
      els.dupPlanError.textContent = `Maxgränsen på ${window.DataService.MAX_PLANS_PER_ACADEMIC_YEAR} planeringar för läsåret ${targetAcademicYear} är uppnådd.`;
      els.dupPlanError.hidden = false;
      return;
    }

    els.dupPlanError.hidden = true;

    // Vid duplicering till ANNAT läsår -> gå till Steg B (Granska datum & veckor + krockar)
    if (targetAcademicYear !== sourcePlan.academicYear && window.DuplicationHelper) {
      const draft = window.DuplicationHelper.buildPlanDuplicationDraft(sourcePlan, {
        targetAcademicYear,
        dateMode,
        resetChecklists,
        includeAttachments
      });
      draft.newName = newName;
      appState.dupDraft = draft;
      renderDuplicateReviewStep();
      return;
    }

    // Samma läsår -> duplicera direkt och visa sammanfattning (Steg C)
    await executeDuplicatePlan({
      sourcePlanId: sourcePlan.id,
      newName,
      targetAcademicYear,
      dateMode,
      resetChecklists,
      includeAttachments,
      reviewedActivities: null,
      triggerBtn: els.btnDupNextOrSubmit,
      errorEl: els.dupPlanError
    });
  }

  async function handleDuplicateReviewConfirm() {
    if (!appState.isEditMode || !appState.dupDraft) return;
    const draft = appState.dupDraft;
    await executeDuplicatePlan({
      sourcePlanId: draft.sourcePlanId,
      newName: draft.newName,
      targetAcademicYear: draft.targetAcademicYear,
      dateMode: draft.dateMode,
      resetChecklists: draft.resetChecklists,
      includeAttachments: draft.includeAttachments,
      reviewedActivities: draft.items,
      triggerBtn: els.btnDupConfirmCreate,
      errorEl: els.dupReviewError
    });
  }

  function handleDeletePlan(plan) {
    if (!appState.isEditMode) return;
    const totalFiles = window.DataService.files.getTotalAttachmentCountForPlan(plan);
    const filesNotice =
      totalFiles > 0
        ? `\n\nOBS: Planeringen innehåller även ${totalFiles} ${
            totalFiles === 1 ? 'kopplad fil' : 'kopplade filer'
          } i Filbiblioteket som också kommer att raderas och städas bort permanent.`
        : '';

    if (
      window.confirm(
        `Är du säker på att du vill ta bort läsårsplaneringen "${plan.name}" (${plan.academicYear})?\n\nAlla aktiviteter och checklistor i denna planering raderas permanent.${filesNotice}`
      )
    ) {
      window.DataService.plans.deletePlan(plan.id);
      if (appState.libraryFolderPlanId === plan.id) {
        appState.libraryFolderPlanId = null;
      }
      renderAuthenticatedApp();
      showToast(
        totalFiles > 0
          ? `Planeringen "${plan.name}" och dess ${totalFiles} filer har tagits bort.`
          : `Planeringen "${plan.name}" har tagits bort.`
      );
    }
  }

  // =========================================================================
  // VY C: Separat sökbart Filbibliotek (Mappvy & Listvy)
  // =========================================================================

  function switchLibraryViewMode(mode) {
    appState.libraryViewMode = mode === 'list' ? 'list' : 'folders';
    els.btnLibViewFolders.classList.toggle('active', appState.libraryViewMode === 'folders');
    els.btnLibViewList.classList.toggle('active', appState.libraryViewMode === 'list');
    els.libSectionFolders.classList.toggle('active', appState.libraryViewMode === 'folders');
    els.libSectionList.classList.toggle('active', appState.libraryViewMode === 'list');
    renderAuthenticatedApp();
  }

  function renderFileLibrary(school, preloadedFiles = null) {
    const allFiles =
      preloadedFiles || window.DataService.files.getAllFilesForSchool(school.id);
    els.libraryTotalFilesBadge.textContent = `${allFiles.length} ${
      allFiles.length === 1 ? 'fil totalt' : 'filer totalt'
    }`;

    const isFolders = appState.libraryViewMode !== 'list';
    els.btnLibViewFolders.classList.toggle('active', isFolders);
    els.btnLibViewList.classList.toggle('active', !isFolders);
    els.libSectionFolders.classList.toggle('active', isFolders);
    els.libSectionList.classList.toggle('active', !isFolders);

    if (isFolders) {
      renderLibraryFolderView(school);
    } else {
      renderLibraryListView(school);
    }
  }

  function renderLibraryFolderView(school) {
    const folderTree = window.DataService.files.getFolderTreeForSchool(school.id);

    // Kontrollera att valt läsår och vald planering fortfarande existerar
    let activeYearFolder = null;
    if (appState.libraryFolderYear) {
      activeYearFolder =
        folderTree.find((yf) => yf.academicYear === appState.libraryFolderYear) || null;
      if (!activeYearFolder) {
        appState.libraryFolderYear = null;
        appState.libraryFolderPlanId = null;
      }
    }

    let activePlanFolder = null;
    if (activeYearFolder && appState.libraryFolderPlanId) {
      activePlanFolder =
        activeYearFolder.planFolders.find(
          (pf) => pf.planId === appState.libraryFolderPlanId
        ) || null;
      if (!activePlanFolder) {
        appState.libraryFolderPlanId = null;
      }
    }

    // Bygg mapp-brödsmulor
    els.folderBreadcrumbs.innerHTML = '';

    const rootBtn = document.createElement('button');
    rootBtn.type = 'button';
    rootBtn.className = `folder-crumb-btn ${!activeYearFolder ? 'is-current' : ''}`;
    rootBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
      </svg>
      <span>Alla läsår (${folderTree.length})</span>
    `;
    rootBtn.addEventListener('click', () => {
      appState.libraryFolderYear = null;
      appState.libraryFolderPlanId = null;
      renderAuthenticatedApp();
    });
    els.folderBreadcrumbs.appendChild(rootBtn);

    if (activeYearFolder) {
      const sep1 = document.createElement('span');
      sep1.className = 'folder-crumb-sep';
      sep1.textContent = '›';
      els.folderBreadcrumbs.appendChild(sep1);

      const yearBtn = document.createElement('button');
      yearBtn.type = 'button';
      yearBtn.className = `folder-crumb-btn ${!activePlanFolder ? 'is-current' : ''}`;
      yearBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
        </svg>
        <span>Läsår ${escapeHtml(activeYearFolder.academicYear)}</span>
      `;
      yearBtn.addEventListener('click', () => {
        appState.libraryFolderPlanId = null;
        renderAuthenticatedApp();
      });
      els.folderBreadcrumbs.appendChild(yearBtn);
    }

    if (activePlanFolder) {
      const sep2 = document.createElement('span');
      sep2.className = 'folder-crumb-sep';
      sep2.textContent = '›';
      els.folderBreadcrumbs.appendChild(sep2);

      const planCrumb = document.createElement('button');
      planCrumb.type = 'button';
      planCrumb.className = 'folder-crumb-btn is-current';
      planCrumb.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>${escapeHtml(activePlanFolder.planName)}</span>
      `;
      els.folderBreadcrumbs.appendChild(planCrumb);
    }

    els.btnFolderUp.hidden = !activeYearFolder;

    // Visa uppladdningsrutan ("Ladda upp fil här") endast när vi är inne i en planerings mapp (Nivå 3)
    if (activePlanFolder) {
      if (appState.isEditMode) {
        els.planFolderUploadBox.hidden = false;
        els.planFolderReadHint.hidden = true;
        els.planFolderUploadTitle.textContent = `Ladda upp fil direkt i "${activePlanFolder.planName}" (${activePlanFolder.academicYear})`;
      } else {
        els.planFolderUploadBox.hidden = true;
        els.planFolderReadHint.hidden = false;
      }
    } else {
      els.planFolderUploadBox.hidden = true;
      els.planFolderReadHint.hidden = true;
    }

    els.folderViewContainer.innerHTML = '';

    // --- NIVÅ 1: Översta nivån (Mappar sorterade efter Läsår) ---
    if (!activeYearFolder) {
      if (folderTree.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'empty-state-box';
        emptyDiv.innerHTML = `
          <p style="font-weight: 800; font-size: 1.15rem; margin: 0 0 0.35rem 0; color: var(--text-black);">
            Inga läsårsmappar hittades ännu
          </p>
          <p style="margin: 0; font-size: 0.94rem;">
            När skolan skapar läsårsplaneringar dyker deras läsårsmappar automatiskt upp här.
          </p>
        `;
        els.folderViewContainer.appendChild(emptyDiv);
        return;
      }

      const grid = document.createElement('div');
      grid.className = 'folder-grid';

      folderTree.forEach((yf) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'folder-card folder-variant-year';
        card.innerHTML = `
          <div class="folder-card-top">
            <div class="folder-icon-box" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
              </svg>
            </div>
            <div class="folder-title-group">
              <span class="folder-type-kicker">Läsårsmapp</span>
              <h3 class="folder-card-title">Läsår ${escapeHtml(yf.academicYear)}</h3>
              <p class="folder-card-desc">
                Innehåller ${yf.planCount} ${
          yf.planCount === 1 ? 'läsårsplanering' : 'läsårsplaneringar'
        }
              </p>
            </div>
          </div>

          <div class="folder-card-bottom">
            <div class="folder-stats-pills">
              <span class="badge badge-blue">${yf.planCount} ${
          yf.planCount === 1 ? 'mapp' : 'mappar'
        }</span>
              <span class="badge badge-orange">${yf.fileCount} ${
          yf.fileCount === 1 ? 'fil' : 'filer'
        }</span>
            </div>
            <span class="folder-open-cta">
              <span>Öppna läsår</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </span>
          </div>
        `;
        card.addEventListener('click', () => {
          appState.libraryFolderYear = yf.academicYear;
          appState.libraryFolderPlanId = null;
          renderAuthenticatedApp();
        });
        grid.appendChild(card);
      });

      els.folderViewContainer.appendChild(grid);
      return;
    }

    // --- NIVÅ 2: Inuti ett läsårs mapp (Varje läsårsplanering har en egen mapp) ---
    if (!activePlanFolder) {
      const grid = document.createElement('div');
      grid.className = 'folder-grid';

      activeYearFolder.planFolders.forEach((pf) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'folder-card folder-variant-plan';
        card.innerHTML = `
          <div class="folder-card-top">
            <div class="folder-icon-box" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
              </svg>
            </div>
            <div class="folder-title-group">
              <span class="folder-type-kicker">Planeringsmapp • ${escapeHtml(
                pf.academicYear
              )}</span>
              <h3 class="folder-card-title">${escapeHtml(pf.planName)}</h3>
              <p class="folder-card-desc">
                ${escapeHtml(pf.description || 'Öppna mappen för att se planeringens alla filer.')}
              </p>
            </div>
          </div>

          <div class="folder-card-bottom">
            <div class="folder-stats-pills">
              <span class="badge badge-orange">${pf.fileCount} ${
          pf.fileCount === 1 ? 'bifogad fil' : 'bifogade filer'
        }</span>
            </div>
            <span class="folder-open-cta">
              <span>Öppna mapp</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </span>
          </div>
        `;
        card.addEventListener('click', () => {
          appState.libraryFolderPlanId = pf.planId;
          renderAuthenticatedApp();
        });
        grid.appendChild(card);
      });

      els.folderViewContainer.appendChild(grid);
      return;
    }

    // --- NIVÅ 3: Inuti planeringens mapp (Visar alla filer i planeringen) ---
    const filesInPlan = activePlanFolder.files || [];

    if (filesInPlan.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'empty-state-box';
      emptyDiv.innerHTML = `
        <p style="font-weight: 800; font-size: 1.14rem; margin: 0 0 0.35rem 0; color: var(--text-black);">
          Inga filer i mappen "${escapeHtml(activePlanFolder.planName)}" ännu
        </p>
        <p style="margin: 0 0 1rem 0; font-size: 0.94rem;">
          ${
            appState.isEditMode
              ? 'Klicka på "Ladda upp fil här" ovan för att lägga till en allmän fil i planeringen, eller bifoga filer inuti planeringens aktiviteter.'
              : 'Lås upp Redigeringsläge om du vill ladda upp filer i denna planeringsmapp eller på aktiviteter.'
          }
        </p>
      `;
      const openPlanBtn = document.createElement('button');
      openPlanBtn.type = 'button';
      openPlanBtn.className = 'btn btn-secondary-blue';
      openPlanBtn.textContent = `Gå till planeringen "${activePlanFolder.planName}"`;
      openPlanBtn.addEventListener('click', () => openPlanWorkspace(activePlanFolder.planId));
      emptyDiv.appendChild(openPlanBtn);

      els.folderViewContainer.appendChild(emptyDiv);
      return;
    }

    const headerRow = document.createElement('div');
    headerRow.className = 'library-table-header';
    headerRow.setAttribute('aria-hidden', 'true');
    headerRow.innerHTML = `
      <div>Filnamn & Typ / Storlek</div>
      <div>Planering</div>
      <div>Tillhör aktivitet</div>
      <div>Uppladdad</div>
      <div style="text-align: right;">Åtgärder</div>
    `;
    els.folderViewContainer.appendChild(headerRow);

    const listWrap = document.createElement('div');
    listWrap.className = 'library-list-container';
    filesInPlan.forEach((entry) => {
      listWrap.appendChild(createLibraryFileRowElement(entry));
    });
    els.folderViewContainer.appendChild(listWrap);
  }

  // --- VY 2 I FILBIBLIOTEKET: Listvy ("Visa alla filer") ---

  function renderLibraryListView(school) {
    if (!school) return;

    // Säkerställ att alla läsår som finns på skolan även finns i läsårsfiltret
    const allPlans = window.DataService.plans.getPlansForSchool(school.id);
    allPlans.forEach((p) => {
      if (p.academicYear) {
        ensureAcademicYearOptionExists(els.selectLibYear, p.academicYear);
      }
    });

    els.selectLibYear.value = appState.libraryYearFilter || 'all';
    els.selectLibSort.value = appState.librarySortBy || 'date_desc';
    els.inputLibSearch.value = appState.librarySearchQuery || '';
    els.btnLibClearSearch.hidden = !appState.librarySearchQuery;

    const matchingFiles = window.DataService.files.getAllFilesForSchool(school.id, {
      academicYear: appState.libraryYearFilter || 'all',
      searchQuery: appState.librarySearchQuery || '',
      sortBy: appState.librarySortBy || 'date_desc'
    });

    els.libraryListContainer.innerHTML = '';

    if (matchingFiles.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'empty-state-box';
      const hasFilter =
        Boolean(appState.librarySearchQuery) ||
        (appState.libraryYearFilter && appState.libraryYearFilter !== 'all');
      emptyDiv.innerHTML = `
        <p style="font-weight: 800; font-size: 1.14rem; margin: 0 0 0.35rem 0; color: var(--text-black);">
          ${
            hasFilter
              ? 'Inga filer matchade din sökning eller ditt läsårsfilter'
              : 'Inga filer har laddats upp på skolan ännu'
          }
        </p>
        <p style="margin: 0; font-size: 0.94rem;">
          ${
            hasFilter
              ? 'Prova att rensa sökfältet eller välj "Alla läsår" i filtret ovan.'
              : 'Filer som bifogas på aktiviteter eller laddas upp i en planeringsmapp samlas automatiskt här.'
          }
        </p>
      `;
      els.libraryListContainer.appendChild(emptyDiv);
      return;
    }

    matchingFiles.forEach((entry) => {
      els.libraryListContainer.appendChild(createLibraryFileRowElement(entry));
    });
  }

  /**
   * Skapar en filrad i Filbiblioteket (används både inne i en planeringsmapp i Mappvyn och i Listvyn).
   */
  function createLibraryFileRowElement(entry) {
    const { attachment } = entry;
    const cat = window.DataService.files.getFileCategory(attachment);
    const badgeLabel = window.DataService.files.getFileTypeBadgeLabel(attachment);
    const sizeStr = window.DataService.files.formatFileSize(attachment.size);
    const isPreviewable = window.DataService.files.isPreviewable(attachment);
    const dateStr = window.DateUtils.formatSwedishDate(attachment.createdAt);

    const badgeClass =
      cat === 'pdf'
        ? 'badge-type-pdf'
        : cat === 'image'
        ? 'badge-type-image'
        : cat === 'text'
        ? 'badge-type-text'
        : 'badge-type-other';

    const row = document.createElement('div');
    row.className = `library-file-row ${
      entry.sourceType === 'plan' ? 'file-source-plan' : ''
    }`;

    // Kolumn 1: Filtyp, Filnamn & Storlek
    const colMain = document.createElement('div');
    colMain.className = 'library-file-main';

    const badgeSpan = document.createElement('span');
    badgeSpan.className = `file-type-badge ${badgeClass}`;
    badgeSpan.textContent = badgeLabel;
    colMain.appendChild(badgeSpan);

    const titleWrap = document.createElement('div');
    titleWrap.style.display = 'flex';
    titleWrap.style.flexDirection = 'column';
    titleWrap.style.minWidth = '0';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'library-file-title-btn';
    titleBtn.textContent = attachment.name;
    titleBtn.title = isPreviewable
      ? `Förhandsgranska "${attachment.name}"`
      : `Ladda ner "${attachment.name}"`;
    titleBtn.addEventListener('click', () => {
      if (isPreviewable) {
        openFilePreviewModal(attachment);
      } else {
        downloadAttachment(attachment);
      }
    });

    const subMeta = document.createElement('span');
    subMeta.className = 'library-file-submeta';
    subMeta.textContent = `${badgeLabel} • ${sizeStr}`;

    titleWrap.appendChild(titleBtn);
    titleWrap.appendChild(subMeta);
    colMain.appendChild(titleWrap);

    // Kolumn 2: Läsår & Planering
    const colPlan = document.createElement('div');
    colPlan.className = 'library-plan-cell';

    const yearBadge = document.createElement('span');
    yearBadge.className = 'badge badge-neutral';
    yearBadge.style.width = 'fit-content';
    yearBadge.style.fontSize = '0.73rem';
    yearBadge.textContent = `Läsår ${entry.academicYear}`;

    const planBtn = document.createElement('button');
    planBtn.type = 'button';
    planBtn.className = 'library-plan-link-btn';
    planBtn.textContent = entry.planName;
    planBtn.title = `Öppna läsårsplaneringen "${entry.planName}"`;
    planBtn.addEventListener('click', () => {
      openPlanWorkspace(entry.planId);
    });

    colPlan.appendChild(yearBadge);
    colPlan.appendChild(planBtn);

    // Kolumn 3: Koppling till aktivitet (eller allmän planeringsfil)
    const colSource = document.createElement('div');
    colSource.className = 'library-source-cell';

    if (entry.sourceType === 'activity' || entry.sourceType === 'subActivity') {
      const actLinkBtn = document.createElement('button');
      actLinkBtn.type = 'button';
      actLinkBtn.className = 'library-activity-link-btn';
      actLinkBtn.title = `Öppna aktiviteten "${entry.sourceLabel}"`;
      actLinkBtn.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
        </svg>
        <span>${escapeHtml(entry.sourceLabel)} ›</span>
      `;
      actLinkBtn.addEventListener('click', () => {
        jumpToActivityFromLibrary(entry);
      });
      colSource.appendChild(actLinkBtn);
    } else {
      const generalTag = document.createElement('span');
      generalTag.className = 'library-plan-general-tag';
      generalTag.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>Allmän fil i planeringen</span>
      `;
      colSource.appendChild(generalTag);
    }

    // Kolumn 4: Datum
    const colDate = document.createElement('div');
    colDate.className = 'library-date-cell';
    colDate.textContent = dateStr;

    // Kolumn 5: Åtgärdsknappar (Förhandsgranska, Ladda ner, Ta bort i redigeringsläge)
    const colActions = document.createElement('div');
    colActions.className = 'library-actions-cell';

    if (isPreviewable) {
      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'btn btn-secondary-blue btn-sm';
      previewBtn.title = `Förhandsgranska ${attachment.name}`;
      previewBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        <span>Visa</span>
      `;
      previewBtn.addEventListener('click', () => openFilePreviewModal(attachment));
      colActions.appendChild(previewBtn);
    }

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'btn btn-primary-blue btn-sm';
    downloadBtn.title = `Ladda ner ${attachment.name}`;
    downloadBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
      <span>Ladda ner</span>
    `;
    downloadBtn.addEventListener('click', () => downloadAttachment(attachment));
    colActions.appendChild(downloadBtn);

    if (appState.isEditMode) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger-ghost btn-sm edit-only';
      delBtn.title = `Ta bort ${attachment.name}`;
      delBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
        <span>Ta bort</span>
      `;
      delBtn.addEventListener('click', () => handleDeleteLibraryFileEntry(entry));
      colActions.appendChild(delBtn);
    }

    row.appendChild(colMain);
    row.appendChild(colPlan);
    row.appendChild(colSource);
    row.appendChild(colDate);
    row.appendChild(colActions);

    return row;
  }

  async function handlePlanFolderFilesSelected(fileList) {
    if (
      !appState.isEditMode ||
      !appState.libraryFolderPlanId ||
      !fileList ||
      fileList.length === 0
    ) {
      return;
    }

    try {
      const uploaded = await window.DataService.files.readFilesFromInput(fileList);
      if (uploaded.length === 0) return;

      window.DataService.plans.addAttachmentsToPlan(
        appState.libraryFolderPlanId,
        uploaded
      );

      renderAuthenticatedApp();
      showToast(
        uploaded.length === 1
          ? `Filen "${uploaded[0].name}" laddades upp i planeringens mapp!`
          : `${uploaded.length} filer laddades upp i planeringens mapp!`
      );
    } catch (err) {
      console.error('Kunde inte ladda upp fil till planeringsmapp:', err);
      showToast('Kunde inte läsa in filen. Försök igen.');
    }
  }

  function handleDeleteLibraryFileEntry(entry) {
    if (!appState.isEditMode || !entry) return;
    const fileName = entry.attachment?.name || 'filen';
    const contextDesc =
      entry.sourceType === 'plan'
        ? `planeringen "${entry.planName}"`
        : `aktiviteten "${entry.sourceLabel}"`;

    if (
      window.confirm(
        `Är du säker på att du vill ta bort filen "${fileName}" från ${contextDesc}?`
      )
    ) {
      window.DataService.files.deleteFileEntry({
        planId: entry.planId,
        attachmentId: entry.attachment.id,
        sourceType: entry.sourceType,
        activityId: entry.activityId,
        subActivityId: entry.subActivityId
      });
      renderAuthenticatedApp();
      showToast(`Filen "${fileName}" togs bort.`);
    }
  }

  function jumpToActivityFromLibrary(entry) {
    if (!entry || !entry.planId || !entry.activityId) return;
    const plan = window.DataService.plans.getPlanById(entry.planId);
    if (!plan) return;

    // Om aktiviteten ligger på en annan termin än den som senast var vald i planeringen, växla till aktivitetens termin
    if (entry.activityTerm && entry.activityTerm !== plan.selectedTerm) {
      const { htYear, vtYear } = window.DateUtils.parseAcademicYear(
        plan.academicYear,
        plan.selectedYear || 2026
      );
      window.DataService.plans.updatePlan(plan.id, {
        selectedTerm: entry.activityTerm,
        selectedYear: entry.activityTerm === 'ht' ? htYear : vtYear
      });
    }

    appState.isFileLibraryOpen = false;
    appState.currentPlanId = plan.id;
    renderAuthenticatedApp();
    openActivityModal(entry.activityId, entry.subActivityIndex || 0);
  }

  // =========================================================================
  // VY B: Öppnad Läsårsplanering (Termin- & Vy-växling + Rendering)
  // =========================================================================

  function switchTerm(newTerm) {
    const plan = getActivePlan();
    if (!plan || plan.selectedTerm === newTerm) return;

    const targetYear = getCalendarYearForPlan(plan, newTerm);

    window.DataService.plans.updatePlan(plan.id, {
      selectedTerm: newTerm,
      selectedYear: targetYear
    });

    if (els.timelineScrollContainer) {
      els.timelineScrollContainer.scrollLeft = 0;
    }

    renderAuthenticatedApp();
  }

  function switchView(newView) {
    appState.activeView = newView;
    els.btnViewOverview.classList.toggle('active', newView === 'overview');
    els.btnViewList.classList.toggle('active', newView === 'list');
    els.viewOverview.classList.toggle('active', newView === 'overview');
    els.viewList.classList.toggle('active', newView === 'list');
  }

  /**
   * Genererar terminsveckor anpassade efter skolans läsårstider & lov (C1),
   * med 2 veckors planeringsmarginal före terminsstart samt garanti att inga
   * befintliga aktiviteter försvinner. Stöder även 'full' (Hela läsåret med
   * Jullov/Nyår-avdelare mellan HT och VT).
   */
  function getTermWeekDataForPlan(plan, termOverride = null, activitiesOverride = null) {
    if (!plan) {
      const fallbackTerm = termOverride === 'vt' ? 'vt' : 'ht';
      const base = window.DateUtils.generateTermWeeks(fallbackTerm, 2026);
      return {
        weeks: base.weeks.map((w) => ({ ...w, term: fallbackTerm, weekKey: `${fallbackTerm}-${w.weekNumber}` })),
        monthGroups: base.monthGroups.map((mg) => ({
          ...mg,
          term: fallbackTerm,
          firstWeekKey: `${fallbackTerm}-${mg.weeks[0]}`,
          lastWeekKey: `${fallbackTerm}-${mg.weeks[mg.weeks.length - 1]}`
        }))
      };
    }

    const term = termOverride || plan.selectedTerm || 'ht';
    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(plan.academicYear, 2026);

    const buildSingleTerm = (singleTerm, calYear, acts) => {
      let data;
      if (
        window.SchoolCalendar &&
        window.SchoolCalendar.generateTermWeeksForSchool &&
        window.DataService.calendar
      ) {
        const calConfig = window.DataService.calendar.getCalendar(
          plan.schoolId,
          plan.academicYear
        );
        data = window.SchoolCalendar.generateTermWeeksForSchool(
          singleTerm,
          calYear,
          calConfig,
          acts
        );
      } else {
        data = window.DateUtils.generateTermWeeks(singleTerm, calYear);
      }
      return {
        weeks: (data.weeks || []).map((w) => ({
          ...w,
          term: singleTerm,
          weekKey: `${singleTerm}-${w.weekNumber}`
        })),
        monthGroups: (data.monthGroups || []).map((mg) => ({
          ...mg,
          term: singleTerm,
          firstWeekKey: `${singleTerm}-${mg.weeks[0]}`,
          lastWeekKey: `${singleTerm}-${mg.weeks[mg.weeks.length - 1]}`
        }))
      };
    };

    if (term === 'full') {
      const allActs = activitiesOverride || window.DataService.activities.getActivitiesByTerm(plan.id, 'full');
      const htActs = allActs.filter((a) => a.term !== 'vt');
      const vtActs = allActs.filter((a) => a.term === 'vt');
      const htData = buildSingleTerm('ht', htYear, htActs);
      const vtData = buildSingleTerm('vt', vtYear, vtActs);
      const dividerCol = {
        isDivider: true,
        weekKey: 'divider-jullov',
        label: 'Jullov / Nyår',
        shortLabel: 'Nyår',
        subtitle: `${htYear}/${vtYear}`
      };
      return {
        htYear,
        vtYear,
        weeks: [...htData.weeks, dividerCol, ...vtData.weeks],
        monthGroups: [
          ...htData.monthGroups,
          {
            isDivider: true,
            monthName: 'Jullov',
            colspan: 1,
            term: 'divider',
            firstWeekKey: 'divider-jullov',
            lastWeekKey: 'divider-jullov'
          },
          ...vtData.monthGroups
        ]
      };
    }

    const singleTerm = term === 'vt' ? 'vt' : 'ht';
    const year = singleTerm === 'vt' ? vtYear : htYear;
    const activities =
      activitiesOverride ||
      window.DataService.activities.getActivitiesByTerm(plan.id, singleTerm);
    return buildSingleTerm(singleTerm, year, activities);
  }

  function renderPlanWorkspace(plan) {
    const term = plan.selectedTerm || 'ht';
    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(plan.academicYear, 2026);
    const year = term === 'vt' ? vtYear : htYear;

    const rows = window.DataService.plans.getRowsForPlan(plan.id);
    const activities = window.DataService.activities.getActivitiesByTerm(plan.id, term);
    const termWeekData = getTermWeekDataForPlan(plan, term, activities);

    // Uppdatera planeringens kontrollrad i sidhuvudet
    els.activePlanNamePill.textContent = plan.name;
    els.activePlanYearPill.textContent = `Läsår ${plan.academicYear}`;

    els.btnTermHt.classList.toggle('active', term === 'ht');
    els.btnTermVt.classList.toggle('active', term === 'vt');
    if (els.btnTermFull) {
      els.btnTermFull.classList.toggle('active', term === 'full');
    }

    if (term === 'full') {
      els.termSummaryPill.textContent = `Hela läsåret ${plan.academicYear} • Aug–Jun (${activities.length} akt.)`;
    } else {
      const termLabel = term === 'ht' ? 'Hösttermin' : 'Vårtermin';
      const monthsLabel = term === 'ht' ? 'Aug–Dec' : 'Jan–Jun';
      const realWeeks = termWeekData.weeks.filter((w) => !w.isDivider);
      const firstWeek = realWeeks[0]?.weekNumber;
      const lastWeek = realWeeks[realWeeks.length - 1]?.weekNumber;
      els.termSummaryPill.textContent = `${termLabel} ${year} • ${monthsLabel} (V. ${firstWeek}–${lastWeek} • ${activities.length} akt.)`;
    }

    // Synka sök- och ansvarigfiltret i planeringsvyn (Steg 3)
    const activeSearchQuery = String(appState.planSearchQuery || '');
    if (els.inputPlanSearch && els.inputPlanSearch.value !== activeSearchQuery) {
      els.inputPlanSearch.value = activeSearchQuery;
    }
    if (els.btnClearPlanSearch) {
      els.btnClearPlanSearch.hidden = !activeSearchQuery;
    }

    const trimmedQuery = activeSearchQuery.trim();
    if (els.planSearchHitCounter) {
      if (!trimmedQuery) {
        els.planSearchHitCounter.hidden = true;
        els.planSearchHitCounter.classList.remove('is-zero-hits');
      } else {
        const matchCount = activities.filter((act) =>
          doesActivityMatchPlanSearch(act, trimmedQuery)
        ).length;
        els.planSearchHitCounter.textContent = `${matchCount} av ${activities.length} ${
          matchCount === 1 ? 'träff' : 'träffar'
        }`;
        els.planSearchHitCounter.classList.toggle('is-zero-hits', matchCount === 0);
        els.planSearchHitCounter.hidden = false;
      }
    }

    renderOverviewView(term, year, termWeekData, rows, activities);
    renderListView(term, year, termWeekData, rows, activities);
  }

  /**
   * Kontrollerar om en aktivitet (eller någon av dess delaktiviteter) matchar
   * sök- och ansvarigfiltret inne i planeringsvyn.
   */
  function doesActivityMatchPlanSearch(activity, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    if (!activity) return false;

    const labelName = getLabelMeta(activity.labelId).name.toLowerCase();
    if (
      String(activity.title || '').toLowerCase().includes(q) ||
      String(activity.description || '').toLowerCase().includes(q) ||
      String(activity.responsible || '').toLowerCase().includes(q) ||
      labelName.includes(q)
    ) {
      return true;
    }

    if (activity.isMultiActivity && Array.isArray(activity.subActivities)) {
      return activity.subActivities.some(
        (sub) =>
          String(sub.title || '').toLowerCase().includes(q) ||
          String(sub.description || '').toLowerCase().includes(q) ||
          String(sub.responsible || '').toLowerCase().includes(q)
      );
    }

    return false;
  }

  function ensureAcademicYearOptionExists(selectEl, academicYear) {
    if (!academicYear) return;
    const strVal = String(academicYear);
    const exists = Array.from(selectEl.options).some((opt) => opt.value === strVal);
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = strVal;
      opt.textContent = strVal;
      selectEl.appendChild(opt);
    }
  }

  function getLabelMeta(labelId) {
    if (window.DataService && window.DataService.getActivityLabelById) {
      return window.DataService.getActivityLabelById(labelId);
    }
    return { id: 'ovrigt', name: 'Övrigt', color: '#475569' };
  }

  function updateModalHeaderLabelBadge(labelId) {
    if (!els.modalLabelBadge) return;
    const meta = getLabelMeta(labelId);
    els.modalLabelBadge.textContent = meta.name;
    els.modalLabelBadge.className = `badge activity-label-pill label-theme-${meta.id}`;
  }

  function renderLabelPicker(selectedLabelId) {
    if (!els.activityLabelPicker) return;
    const labels = window.DataService?.ACTIVITY_LABELS || [];
    const activeId = getLabelMeta(selectedLabelId).id;
    appState.selectedLabelIdDraft = activeId;
    if (els.inputActLabel) {
      els.inputActLabel.value = activeId;
    }
    updateModalHeaderLabelBadge(activeId);

    els.activityLabelPicker.innerHTML = '';
    labels.forEach((lbl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `label-picker-option label-theme-${lbl.id} ${
        lbl.id === activeId ? 'is-selected' : ''
      }`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(lbl.id === activeId));
      btn.innerHTML = `
        <span class="label-picker-swatch" aria-hidden="true"></span>
        <span>${escapeHtml(lbl.name)}</span>
      `;
      btn.addEventListener('click', () => {
        appState.selectedLabelIdDraft = lbl.id;
        if (els.inputActLabel) {
          els.inputActLabel.value = lbl.id;
        }
        renderLabelPicker(lbl.id);
      });
      els.activityLabelPicker.appendChild(btn);
    });
  }

  function scrollToCurrentWeek() {
    if (!els.timelineThead || !els.timelineScrollContainer) return;
    const currentWeekInfo = window.DateUtils.getCurrentWeekAndYear();
    const targetCol = els.timelineThead.querySelector('th.current-week-col');
    if (targetCol) {
      const stickyWidth = 230;
      const offsetLeft = targetCol.offsetLeft - stickyWidth - 24;
      els.timelineScrollContainer.scrollTo({
        left: Math.max(0, offsetLeft),
        behavior: 'smooth'
      });
      showToast(`Visar innevarande vecka (V. ${currentWeekInfo.weekNumber}).`);
    } else {
      showToast(
        `Innevarande vecka (V. ${currentWeekInfo.weekNumber}, ${currentWeekInfo.isoYear}) ingår inte i den visade terminen.`
      );
    }
  }

  // =========================================================================
  // VY 1: Översiktsvy (Horisontell Tidslinje)
  // =========================================================================

  function renderOverviewView(term, year, termWeekData, rows, activities) {
    const { weeks, monthGroups } = termWeekData;
    const currentWeekInfo = window.DateUtils.getCurrentWeekAndYear();
    const prevScrollLeft = els.timelineScrollContainer
      ? els.timelineScrollContainer.scrollLeft
      : 0;

    const monthBoundaryKeys = new Set();
    monthGroups.forEach((mg) => {
      if (!mg.isDivider && mg.lastWeekKey) {
        monthBoundaryKeys.add(mg.lastWeekKey);
      }
    });

    // Snabbknappar för månader (Aug–Dec, Jan–Jun eller Aug–Jun i helårsvy)
    els.monthJumpPills.innerHTML = '';
    monthGroups.forEach((mg) => {
      if (mg.isDivider) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'month-pill-btn';
      btn.textContent = mg.monthName;
      btn.addEventListener('click', () => {
        const targetCol = els.timelineThead.querySelector(
          `th[data-week-key="${mg.firstWeekKey}"]`
        );
        if (targetCol) {
          const stickyWidth = 230;
          const offsetLeft = targetCol.offsetLeft - stickyWidth - 12;
          els.timelineScrollContainer.scrollTo({
            left: Math.max(0, offsetLeft),
            behavior: 'smooth'
          });
        }
      });
      els.monthJumpPills.appendChild(btn);
    });

    // --- Bygg THEAD (Rad 1: Månader, Rad 2: Veckonummer, Rad 3: Datumintervall) ---
    const theadHtml = [];

    theadHtml.push('<tr class="row-months">');
    theadHtml.push('<th class="sticky-col" scope="row">Månader</th>');
    let monthTintIdx = 0;
    monthGroups.forEach((mg) => {
      if (mg.isDivider) {
        theadHtml.push(
          '<th colspan="1" class="term-divider-col term-divider-month" scope="col">Jullov</th>'
        );
        return;
      }
      const altClass = monthTintIdx % 2 === 1 ? 'month-alt' : '';
      monthTintIdx++;
      theadHtml.push(
        `<th colspan="${mg.colspan}" class="${altClass}" scope="colgroup">${escapeHtml(
          mg.monthName
        )}</th>`
      );
    });
    theadHtml.push('</tr>');

    theadHtml.push('<tr class="row-weeks">');
    theadHtml.push('<th class="sticky-col" scope="row">Veckonummer</th>');
    weeks.forEach((w) => {
      if (w.isDivider) {
        theadHtml.push(
          `<th class="term-divider-col term-divider-week" scope="col" title="Övergång mellan Hösttermin och Vårtermin (Jullov / Nyår)"><span>❄️ ${escapeHtml(
            w.shortLabel || 'Nyår'
          )}</span></th>`
        );
        return;
      }

      const isCurrent =
        w.weekNumber === currentWeekInfo.weekNumber && w.isoYear === currentWeekInfo.isoYear;
      const isBoundary = monthBoundaryKeys.has(w.weekKey);
      const calMeta = w.calendarMeta || {};
      const isBreakWeek = Boolean(calMeta.isBreakWeek);
      const isBeforeStart = Boolean(calMeta.isBeforeTermStart);
      const studyDays = Array.isArray(calMeta.studyDays) ? calMeta.studyDays : [];

      const classes = [
        isCurrent ? 'current-week-col' : '',
        isBoundary ? 'month-boundary' : '',
        isBreakWeek ? 'is-break-week' : '',
        isBeforeStart ? 'is-before-term-start' : ''
      ]
        .filter(Boolean)
        .join(' ');
      const currentPill = isCurrent
        ? ' <span class="current-week-header-pill">Denna vecka</span>'
        : '';

      const subBadges = [];
      if (isBreakWeek && calMeta.breakLabel) {
        subBadges.push(
          `<span class="week-break-pill" title="Lovvecka enligt skolans läsårstider">${escapeHtml(
            calMeta.breakLabel
          )}</span>`
        );
      }
      studyDays.forEach((sd) => {
        subBadges.push(
          `<span class="week-studyday-pill" title="${escapeHtml(
            `${sd.label} (${sd.shortDate})`
          )}">Studiedag ${escapeHtml(sd.shortDate)}</span>`
        );
      });
      const subBadgesHtml =
        subBadges.length > 0
          ? `<div class="week-header-sub-badges">${subBadges.join('')}</div>`
          : '';

      const thTitle = isBeforeStart
        ? 'Planeringsmarginal före terminsstart'
        : isBreakWeek && calMeta.breakLabel
        ? `Lovvecka: ${calMeta.breakLabel}`
        : '';

      theadHtml.push(
        `<th data-week-col="${w.weekNumber}" data-week-key="${escapeHtml(
          w.weekKey
        )}" class="${classes}" scope="col"${
          thTitle ? ` title="${escapeHtml(thTitle)}"` : ''
        }><div class="week-header-top-line"><span>V. ${
          w.weekNumber
        }</span>${currentPill}</div>${subBadgesHtml}</th>`
      );
    });
    theadHtml.push('</tr>');

    theadHtml.push('<tr class="row-dates">');
    theadHtml.push('<th class="sticky-col" scope="row">Datumintervall</th>');
    weeks.forEach((w) => {
      if (w.isDivider) {
        theadHtml.push(
          `<th class="term-divider-col term-divider-date">${escapeHtml(
            w.subtitle || ''
          )}</th>`
        );
        return;
      }
      const isCurrent =
        w.weekNumber === currentWeekInfo.weekNumber && w.isoYear === currentWeekInfo.isoYear;
      const isBoundary = monthBoundaryKeys.has(w.weekKey);
      const isBreakWeek = Boolean(w.calendarMeta && w.calendarMeta.isBreakWeek);
      const classes = [
        isCurrent ? 'current-week-col' : '',
        isBoundary ? 'month-boundary' : '',
        isBreakWeek ? 'is-break-week' : ''
      ]
        .filter(Boolean)
        .join(' ');
      theadHtml.push(`<th class="${classes}">${escapeHtml(w.intervalText)}</th>`);
    });
    theadHtml.push('</tr>');

    els.timelineThead.innerHTML = theadHtml.join('');

    // --- Bygg TBODY ---
    els.timelineTbody.innerHTML = '';

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      tr.className = `row-type-${row.type}`;
      tr.dataset.rowId = row.id;

      const tdHeader = document.createElement('td');
      tdHeader.className = 'sticky-col row-header-cell';

      const headerInner = document.createElement('div');
      headerInner.className = 'row-header-inner';

      const headerTop = document.createElement('div');
      headerTop.className = 'row-header-top';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'row-title';
      titleSpan.textContent = row.name;
      headerTop.appendChild(titleSpan);

      if (!row.isSystem && appState.isEditMode) {
        const editRowBtn = document.createElement('button');
        editRowBtn.type = 'button';
        editRowBtn.className = 'btn-row-edit edit-only';
        editRowBtn.title = 'Redigera eller ta bort rad';
        editRowBtn.innerHTML = `
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h9"></path>
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
          </svg>
        `;
        editRowBtn.addEventListener('click', () => openRowModal(row.id));
        headerTop.appendChild(editRowBtn);
      }

      headerInner.appendChild(headerTop);

      if (row.subtitle) {
        const subSpan = document.createElement('span');
        subSpan.className = 'row-subtitle';
        subSpan.textContent = row.subtitle;
        headerInner.appendChild(subSpan);
      }

      tdHeader.appendChild(headerInner);
      tr.appendChild(tdHeader);

      weeks.forEach((w) => {
        if (w.isDivider) {
          const tdDiv = document.createElement('td');
          tdDiv.className = 'timeline-cell term-divider-col term-divider-cell';
          tdDiv.setAttribute('aria-hidden', 'true');
          tr.appendChild(tdDiv);
          return;
        }

        const td = document.createElement('td');
        const isCurrent =
          w.weekNumber === currentWeekInfo.weekNumber && w.isoYear === currentWeekInfo.isoYear;
        const isBoundary = monthBoundaryKeys.has(w.weekKey);
        const isBreakWeek = Boolean(w.calendarMeta && w.calendarMeta.isBreakWeek);

        td.className = [
          'timeline-cell',
          isCurrent ? 'current-week-col' : '',
          isBoundary ? 'month-boundary' : '',
          isBreakWeek ? 'is-break-week' : ''
        ]
          .filter(Boolean)
          .join(' ');
        td.dataset.dropRowId = row.id;
        td.dataset.dropWeek = String(w.weekNumber);
        td.dataset.dropTerm = w.term;
        td.dataset.dropWeekKey = w.weekKey;

        const stack = document.createElement('div');
        stack.className = 'cell-items-stack';

        if (row.id === 'borja_planera') {
          // Systemrad 2 – Planera (visar indikator när aktiviteten har planningWeek === w.weekNumber i samma termin)
          const planningActivities = activities.filter(
            (act) =>
              (act.term === 'vt' ? 'vt' : 'ht') === w.term &&
              act.planningWeek === w.weekNumber
          );

          planningActivities.forEach((act) => {
            const cardEl = createTimelineActivityElement(act, 'planning', w.weekNumber);
            stack.appendChild(cardEl);
          });
        } else {
          // "Att genomföra" eller egen tillagd rad:
          const cellActivities = activities.filter((act) => {
            if ((act.term === 'vt' ? 'vt' : 'ht') !== w.term) return false;
            if (act.rowId !== row.id) return false;
            if (act.isMultiActivity) {
              const endW = act.endWeek || act.executionWeek;
              return w.weekNumber >= act.executionWeek && w.weekNumber <= endW;
            }
            return act.executionWeek === w.weekNumber;
          });

          const variant = row.id === 'genomforande' ? 'execution' : 'other';
          cellActivities.forEach((act) => {
            const cardEl = createTimelineActivityElement(act, variant, w.weekNumber);
            stack.appendChild(cardEl);
          });

          if (appState.isEditMode) {
            const quickAddBtn = document.createElement('button');
            quickAddBtn.type = 'button';
            quickAddBtn.className = 'cell-quick-add edit-only';
            quickAddBtn.textContent = `+ V. ${w.weekNumber}`;
            quickAddBtn.title = `Lägg till aktivitet på "${row.name}" i vecka ${w.weekNumber}`;
            quickAddBtn.addEventListener('click', () => {
              openCreateActivityModal({
                rowId: row.id,
                executionWeek: w.weekNumber,
                term: w.term
              });
            });
            stack.appendChild(quickAddBtn);
          }
        }

        td.appendChild(stack);
        tr.appendChild(td);
      });

      els.timelineTbody.appendChild(tr);
    });

    if (els.timelineScrollContainer && prevScrollLeft > 0) {
      els.timelineScrollContainer.scrollLeft = prevScrollLeft;
    }

    // Etapp 4 (C4): Koppla på dra och släpp ENBART i Redigeringsläge (100 % låst i Läsläge)
    const activePlanForDnd = getActivePlan();
    if (
      appState.isEditMode &&
      activePlanForDnd &&
      window.TimelineDragDrop &&
      typeof window.TimelineDragDrop.attachToTimeline === 'function'
    ) {
      window.TimelineDragDrop.attachToTimeline({
        tbodyEl: els.timelineTbody,
        scrollContainerEl: els.timelineScrollContainer,
        plan: activePlanForDnd,
        renderedWeeks: weeks,
        isEditMode: appState.isEditMode,
        dataService: window.DataService,
        dateUtils: window.DateUtils,
        schoolCalendar: window.SchoolCalendar,
        onAfterMove: (savedScrollLeft) => {
          renderAuthenticatedApp();
          if (els.timelineScrollContainer && typeof savedScrollLeft === 'number') {
            els.timelineScrollContainer.scrollLeft = savedScrollLeft;
          }
        },
        onShowUndoToast: showUndoToast,
        onShowToast: showToast
      });
    }
  }

  function getPaperclipSvg(size = 11) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg>`;
  }

  /**
   * Skapar ett aktivitetskort (eller temakort med flera delaktiviteter) i översiktsvyn.
   */
  function createTimelineActivityElement(activity, mode, currentWeekNumber) {
    const totalAttachments = window.DataService.files.getTotalAttachmentCount(activity);
    const labelMeta = getLabelMeta(activity.labelId);
    const labelThemeClass = `has-label-theme label-theme-${labelMeta.id}`;

    const activePlanQuery = String(appState.planSearchQuery || '').trim();
    let searchStateClass = '';
    if (activePlanQuery) {
      searchStateClass = doesActivityMatchPlanSearch(activity, activePlanQuery)
        ? 'is-search-match'
        : 'is-search-dimmed';
    }

    // 1. Om vi är på den kompakta översta raden "Planera":
    //    Visa en smal, klickbar bricka/pill med SAMMA etikettfärg som själva aktiviteten
    //    och som ENDAST visar aktivitetens titel och vilken vecka den äger rum, t.ex. "Friidrottsdag · v. 38".
    if (mode === 'planning') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `planning-compact-pill ${labelThemeClass} ${searchStateClass}`.trim();
      btn.dataset.dragKind = 'planning';
      btn.dataset.activityId = activity.id;
      btn.dataset.sourceWeek = String(currentWeekNumber);
      btn.dataset.sourceTerm = activity.term === 'vt' ? 'vt' : 'ht';
      btn.dataset.sourceRowId = 'borja_planera';

      const weekRangeStr =
        activity.isMultiActivity && activity.endWeek > activity.executionWeek
          ? `v. ${activity.executionWeek}–${activity.endWeek}`
          : `v. ${activity.executionWeek}`;

      btn.title = `${labelMeta.name}: ${activity.title} · Genomförs ${weekRangeStr}`;
      btn.innerHTML = `
        <span class="drag-handle-grip" aria-hidden="true" title="Dra för att ändra planeringsvecka">⋮⋮</span>
        <span class="planning-pill-dot" aria-hidden="true"></span>
        <span class="planning-pill-label">${escapeHtml(activity.title)} · <span class="planning-pill-week">${escapeHtml(weekRangeStr)}</span></span>
      `;
      btn.addEventListener('click', () => {
        if (window.TimelineDragDrop && window.TimelineDragDrop.wasJustDragging()) return;
        openActivityModal(activity.id, 0);
      });
      return btn;
    }

    // 2. Om det är ett Tema / Event med flera delaktiviteter (isMultiActivity: true)
    if (activity.isMultiActivity) {
      const wrapper = document.createElement('div');
      const isSlate = mode === 'other';

      const startW = Number(activity.executionWeek) || currentWeekNumber;
      const endW = Math.max(startW, Number(activity.endWeek) || startW);
      const totalSpanWeeks = endW - startW + 1;
      const weekStepIndex = Math.min(
        totalSpanWeeks,
        Math.max(1, Number(currentWeekNumber) - startW + 1)
      );

      let spanPositionClass = '';
      if (totalSpanWeeks > 1) {
        if (Number(currentWeekNumber) === startW) {
          spanPositionClass = 'is-span-multi is-span-start';
        } else if (Number(currentWeekNumber) === endW) {
          spanPositionClass = 'is-span-multi is-span-end';
        } else {
          spanPositionClass = 'is-span-multi is-span-middle';
        }
      }

      wrapper.className = `timeline-theme-card ${labelThemeClass} ${
        isSlate ? 'theme-variant-slate' : ''
      } ${spanPositionClass} ${searchStateClass}`.trim();
      wrapper.dataset.dragKind = 'activity';
      wrapper.dataset.activityId = activity.id;
      wrapper.dataset.sourceWeek = String(currentWeekNumber);
      wrapper.dataset.sourceTerm = activity.term === 'vt' ? 'vt' : 'ht';
      wrapper.dataset.sourceRowId = activity.rowId || 'genomforande';

      const subCount = Array.isArray(activity.subActivities)
        ? activity.subActivities.length
        : 0;
      const spanText =
        endW > startW ? `V. ${startW}–${endW}` : `V. ${startW}`;

      // Vilka delaktiviteter sker i just denna vecka?
      const weekSubItems = [];
      if (Array.isArray(activity.subActivities)) {
        activity.subActivities.forEach((sub, idx) => {
          if (Number(sub.week) === Number(currentWeekNumber)) {
            weekSubItems.push({ sub, idx });
          }
        });
      }

      const defaultTabIdx = weekSubItems.length > 0 ? weekSubItems[0].idx : 0;
      const themeAttachHtml =
        totalAttachments > 0
          ? `<span class="item-card-attach-pill" title="Totalt ${totalAttachments} bifogad(e) fil(er) i temat">${getPaperclipSvg(
              10
            )} ${totalAttachments}</span>`
          : '';

      const connectorBarHtml =
        totalSpanWeeks > 1
          ? `<div class="theme-span-connector-bar" title="Sammanhängande tema över ${totalSpanWeeks} veckor">
               <span>Del ${weekStepIndex} av ${totalSpanWeeks}</span>
               <span>${spanText}</span>
             </div>`
          : '';

      const topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.className = 'theme-card-top-btn';
      topBtn.innerHTML = `
        ${connectorBarHtml}
        <div class="theme-clue-row">
          <span class="theme-clue-badge" title="Detta tema rymmer ${subCount} delaktiviteter">
            <span class="drag-handle-grip" aria-hidden="true" title="Dra för att flytta hela temat">⋮⋮</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 17 12 22 22 17"></polyline>
              <polyline points="2 12 12 17 22 12"></polyline>
            </svg>
            Tema • ${subCount} akt.
          </span>
          <span class="item-card-badges-right">
            ${
              activity.status === 'completed'
                ? '<span class="item-card-done-check" title="Status: Genomförd">✓</span>'
                : ''
            }
            ${themeAttachHtml}
            ${
              totalSpanWeeks <= 1
                ? `<span class="theme-span-pill">${spanText}</span>`
                : ''
            }
          </span>
        </div>
        <span class="item-label-pill label-theme-${labelMeta.id}">${escapeHtml(
        labelMeta.name
      )}</span>
        <span class="item-card-title">${escapeHtml(activity.title)}</span>
      `;
      topBtn.addEventListener('click', () => {
        if (window.TimelineDragDrop && window.TimelineDragDrop.wasJustDragging()) return;
        openActivityModal(activity.id, defaultTabIdx);
      });
      wrapper.appendChild(topBtn);

      if (weekSubItems.length > 0) {
        const subList = document.createElement('div');
        subList.className = 'theme-sub-list';

        weekSubItems.forEach(({ sub, idx }) => {
          const subBtn = document.createElement('button');
          subBtn.type = 'button';
          subBtn.className = 'theme-sub-item-btn';
          subBtn.title = `Öppna delaktivitet: ${sub.title}`;

          const dateLabel = sub.exactDate
            ? window.DateUtils.formatExactDateShort(sub.exactDate)
            : '';
          const subAttCount = Array.isArray(sub.attachments) ? sub.attachments.length : 0;
          const subAttBadge =
            subAttCount > 0
              ? `<span class="theme-sub-attach-pill" title="${subAttCount} bifogad(e) fil(er)">${getPaperclipSvg(
                  10
                )} ${subAttCount}</span>`
              : '';

          subBtn.innerHTML = `
            <div class="theme-sub-item-top">
              <span class="theme-sub-item-title">▸ ${escapeHtml(sub.title)}</span>
              ${subAttBadge}
            </div>
            ${
              dateLabel
                ? `<span class="theme-sub-item-date">📅 ${escapeHtml(dateLabel)}</span>`
                : ''
            }
          `;
          subBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openActivityModal(activity.id, idx);
          });
          subList.appendChild(subBtn);
        });

        wrapper.appendChild(subList);
      }

      return wrapper;
    }

    // 3. Vanlig enskild aktivitet
    const btn = document.createElement('button');
    btn.type = 'button';
    const colorClass = mode === 'other' ? 'card-variant-slate' : 'card-variant-blue';
    btn.className = `timeline-item-card ${colorClass} ${labelThemeClass} ${searchStateClass}`.trim();
    btn.dataset.dragKind = 'activity';
    btn.dataset.activityId = activity.id;
    btn.dataset.sourceWeek = String(currentWeekNumber);
    btn.dataset.sourceTerm = activity.term === 'vt' ? 'vt' : 'ht';
    btn.dataset.sourceRowId = activity.rowId || 'genomforande';

    let dateBadgeHtml = '';
    if (activity.exactDate) {
      const shortDate = window.DateUtils.formatExactDateShort(activity.exactDate);
      if (shortDate) {
        dateBadgeHtml = `<span class="item-date-badge">📅 ${escapeHtml(shortDate)}</span>`;
      }
    }

    const attachBadgeHtml =
      totalAttachments > 0
        ? `<span class="item-card-attach-pill" title="${totalAttachments} bifogad(e) fil(er)">${getPaperclipSvg(
            11
          )} ${totalAttachments}</span>`
        : '';

    let checklistBadgeHtml = '';
    if (Array.isArray(activity.checklist) && activity.checklist.length > 0) {
      const doneCount = activity.checklist.filter((c) => c.completed).length;
      checklistBadgeHtml = `<span class="item-card-check-pill" title="Checklista: ${doneCount} av ${activity.checklist.length} klara">${doneCount}/${activity.checklist.length} ✓</span>`;
    }

    const doneStatusCheckHtml =
      activity.status === 'completed'
        ? '<span class="item-card-done-check" title="Status: Genomförd">✓</span>'
        : '';

    btn.innerHTML = `
      <div class="item-card-top-badges">
        <span class="drag-handle-grip" aria-hidden="true" title="Dra för att flytta aktiviteten">⋮⋮</span>
        <span class="item-label-pill label-theme-${labelMeta.id}">${escapeHtml(
      labelMeta.name
    )}</span>
        ${dateBadgeHtml}
        ${doneStatusCheckHtml}
      </div>
      <span class="item-card-title">${escapeHtml(activity.title)}</span>
      <span class="item-card-meta">
        <span>${escapeHtml(activity.responsible || 'Ej angiven')}</span>
        <span class="item-card-badges-right">
          ${attachBadgeHtml}
          ${checklistBadgeHtml}
        </span>
      </span>
    `;

    btn.addEventListener('click', () => {
      if (window.TimelineDragDrop && window.TimelineDragDrop.wasJustDragging()) return;
      openActivityModal(activity.id, 0);
    });
    return btn;
  }

  // =========================================================================
  // VY 2: Listvy (Lodrät kronologisk vy med expandering för teman)
  // =========================================================================

  function renderListView(term, year, termWeekData, rows, activities) {
    const plan = getActivePlan();
    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(
      plan?.academicYear,
      year || 2026
    );
    if (term === 'full') {
      els.listViewHeading.textContent = `Kronologisk aktivitetslista – Hela läsåret ${
        plan?.academicYear || `${htYear}/${vtYear}`
      }`;
    } else {
      const termName = term === 'ht' ? 'Höstterminen' : 'Vårterminen';
      els.listViewHeading.textContent = `Kronologisk aktivitetslista – ${termName} ${year}`;
    }

    const weekMap = new Map();
    termWeekData.weeks.forEach((w) => {
      if (!w.isDivider) {
        weekMap.set(`${w.term}-${w.weekNumber}`, w);
      }
    });
    const lookupWeek = (actTerm, weekNum) =>
      weekMap.get(`${actTerm === 'vt' ? 'vt' : 'ht'}-${weekNum}`) || null;

    const rowMap = new Map();
    rows.forEach((r) => rowMap.set(r.id, r));

    // Kategorifilter-knappar
    const selectableRows = rows.filter((r) => r.id !== 'borja_planera');
    els.listCategoryFilters.innerHTML = '';

    const allFilterBtn = document.createElement('button');
    allFilterBtn.type = 'button';
    allFilterBtn.className = `filter-pill-btn ${
      appState.listCategoryFilter === 'all' ? 'active' : ''
    }`;
    allFilterBtn.textContent = `Alla kategorier (${activities.length})`;
    allFilterBtn.addEventListener('click', () => {
      appState.listCategoryFilter = 'all';
      renderAuthenticatedApp();
    });
    els.listCategoryFilters.appendChild(allFilterBtn);

    selectableRows.forEach((r) => {
      const count = activities.filter((a) => a.rowId === r.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill-btn ${
        appState.listCategoryFilter === r.id ? 'active' : ''
      }`;
      btn.textContent = `${r.name} (${count})`;
      btn.addEventListener('click', () => {
        appState.listCategoryFilter = r.id;
        renderAuthenticatedApp();
      });
      els.listCategoryFilters.appendChild(btn);
    });

    // Etikettfilter-knappar
    const allLabels = window.DataService?.ACTIVITY_LABELS || [];
    if (els.listLabelFilters) {
      els.listLabelFilters.innerHTML = '';

      const allLblBtn = document.createElement('button');
      allLblBtn.type = 'button';
      allLblBtn.className = `filter-pill-btn ${
        appState.listLabelFilter === 'all' ? 'active' : ''
      }`;
      allLblBtn.textContent = 'Alla etiketter';
      allLblBtn.addEventListener('click', () => {
        appState.listLabelFilter = 'all';
        renderAuthenticatedApp();
      });
      els.listLabelFilters.appendChild(allLblBtn);

      allLabels.forEach((lbl) => {
        const count = activities.filter(
          (a) => getLabelMeta(a.labelId).id === lbl.id
        ).length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `filter-pill-btn label-theme-${lbl.id} ${
          appState.listLabelFilter === lbl.id ? 'active' : ''
        }`;
        btn.innerHTML = `
          <span class="filter-label-dot" aria-hidden="true"></span>
          <span>${escapeHtml(lbl.name)} (${count})</span>
        `;
        btn.addEventListener('click', () => {
          appState.listLabelFilter = lbl.id;
          renderAuthenticatedApp();
        });
        els.listLabelFilters.appendChild(btn);
      });
    }

    const activePlanQuery = String(appState.planSearchQuery || '').trim();

    const filteredActivities = activities.filter((a) => {
      const matchRow =
        appState.listCategoryFilter === 'all' || a.rowId === appState.listCategoryFilter;
      const matchLabel =
        appState.listLabelFilter === 'all' ||
        getLabelMeta(a.labelId).id === appState.listLabelFilter;
      const matchSearch =
        !activePlanQuery || doesActivityMatchPlanSearch(a, activePlanQuery);
      return matchRow && matchLabel && matchSearch;
    });

    els.listViewContainer.innerHTML = '';

    if (filteredActivities.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'empty-state-box';
      const hasListFilters =
        appState.listCategoryFilter !== 'all' ||
        appState.listLabelFilter !== 'all' ||
        Boolean(activePlanQuery);
      emptyDiv.innerHTML = `
        <p style="font-weight: 800; font-size: 1.12rem; margin: 0 0 0.35rem 0; color: var(--text-black);">
          ${
            hasListFilters
              ? 'Inga aktiviteter matchade valda filter eller sökord'
              : 'Inga planerade aktiviteter hittades under denna termin'
          }
        </p>
        <p style="margin: 0; font-size: 0.94rem;">
          ${
            hasListFilters
              ? 'Rensa sökfältet eller välj "Alla kategorier" och "Alla etiketter" ovan för att visa alla aktiviteter i terminen.'
              : appState.isEditMode
              ? 'Klicka på den orangea knappen "+ Lägg till" nere till höger för att lägga till ett event.'
              : 'Lås upp Redigeringsläge i sidhuvudet om du vill lägga till nya aktiviteter.'
          }
        </p>
      `;
      els.listViewContainer.appendChild(emptyDiv);
      return;
    }

    const renderActivityListItem = (act) => {
      const actTerm = act.term === 'vt' ? 'vt' : 'ht';
      const execWeekObj = lookupWeek(actTerm, act.executionWeek);
      const endWeekObj = act.endWeek ? lookupWeek(actTerm, act.endWeek) : execWeekObj;
      const planWeekObj = act.planningWeek ? lookupWeek(actTerm, act.planningWeek) : null;
      const rowObj = rowMap.get(act.rowId);
      const rowName = rowObj ? rowObj.name : 'Att genomföra';
      const isMainExecution = act.rowId === 'genomforande';
      const labelMeta = getLabelMeta(act.labelId);
      const labelPillHtml = `<span class="activity-label-pill label-theme-${labelMeta.id}">${escapeHtml(
        labelMeta.name
      )}</span>`;

      let planHtml = `<span class="list-plan-empty">Ingen planeringsvecka angiven</span>`;
      if (act.planningWeek) {
        const planDates = planWeekObj ? `(${planWeekObj.intervalText})` : '';
        planHtml = `
          <div class="list-plan-badge">
            <span>Planera: V. ${act.planningWeek}</span>
            <small>${escapeHtml(planDates)}</small>
          </div>
        `;
      }

      // --- FALL A: Tema / Event med flera delaktiviteter (Visual clue + Lodrät expandering) ---
      if (act.isMultiActivity) {
        const isExpanded =
          appState.expandedThemeIds.has(act.id) || Boolean(activePlanQuery);
        const subCount = Array.isArray(act.subActivities) ? act.subActivities.length : 0;
        const totalThemeAtt = window.DataService.files.getTotalAttachmentCount(act);
        const themeAttBadgeHtml =
          totalThemeAtt > 0
            ? `<span class="list-attachment-badge" title="${totalThemeAtt} bifogad(e) fil(er) i temat">${getPaperclipSvg(
                13
              )} ${totalThemeAtt} ${totalThemeAtt === 1 ? 'fil' : 'filer'}</span>`
            : '';

        const themeGroup = document.createElement('div');
        themeGroup.className = `list-theme-group ${isExpanded ? 'is-expanded' : ''}`;

        const weekBadgeLabel =
          act.endWeek && act.endWeek > act.executionWeek
            ? `V. ${act.executionWeek}–${act.endWeek}`
            : `V. ${act.executionWeek}`;

        let intervalText = execWeekObj ? execWeekObj.intervalText : '–';
        if (
          act.endWeek &&
          act.endWeek > act.executionWeek &&
          execWeekObj &&
          endWeekObj
        ) {
          const startPart = execWeekObj.intervalText.split('–')[0];
          const endPart = endWeekObj.intervalText.split('–')[1];
          intervalText = `${startPart}–${endPart}`;
        }

        const mainRow = document.createElement('div');
        mainRow.className = `list-activity-row is-theme-row has-label-theme label-theme-${
          labelMeta.id
        } ${isMainExecution ? '' : 'row-cat-other'}`;

        mainRow.innerHTML = `
          <div class="list-col-week">
            <span class="list-week-badge">${escapeHtml(weekBadgeLabel)}</span>
          </div>
          <div class="list-col-dates">
            <span class="list-date-interval">${escapeHtml(intervalText)}</span>
          </div>
          <div class="list-col-title list-title-group">
            <div class="list-title-line">
              <span class="list-activity-title">${escapeHtml(act.title)}</span>
              ${labelPillHtml}
              ${
                act.status === 'completed'
                  ? '<span class="list-status-pill status-completed">✓ Genomförd</span>'
                  : act.status === 'in_progress'
                  ? '<span class="list-status-pill status-in_progress">Pågår</span>'
                  : ''
              }
              <span class="list-theme-clue-badge" title="Detta tema rymmer ${subCount} delaktiviteter">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
                  <polyline points="2 17 12 22 22 17"></polyline>
                  <polyline points="2 12 12 17 22 12"></polyline>
                </svg>
                Tema • ${subCount} delaktiviteter
              </span>
              <span class="list-category-tag ${isMainExecution ? 'tag-blue' : ''}">${escapeHtml(
          rowName
        )}</span>
              ${themeAttBadgeHtml}
            </div>
            ${
              act.description
                ? `<span class="list-desc-preview">${escapeHtml(act.description)}</span>`
                : ''
            }
            <div>
              <button type="button" class="btn-expand-theme" data-action="toggle-expand">
                <span>${
                  isExpanded
                    ? `Dölj delaktiviteter (${subCount})`
                    : `Visa alla ${subCount} delaktiviteter i temat`
                }</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </button>
            </div>
          </div>
          <div class="list-col-resp">
            <span class="list-responsible">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              ${escapeHtml(act.responsible || 'Ej angiven')}
            </span>
          </div>
          <div class="list-col-plan">
            ${planHtml}
          </div>
        `;

        mainRow.addEventListener('click', (e) => {
          const expandBtn = e.target.closest('[data-action="toggle-expand"]');
          if (expandBtn) {
            e.stopPropagation();
            if (appState.expandedThemeIds.has(act.id)) {
              appState.expandedThemeIds.delete(act.id);
            } else {
              appState.expandedThemeIds.add(act.id);
            }
            renderAuthenticatedApp();
            return;
          }
          openActivityModal(act.id, 0);
        });

        themeGroup.appendChild(mainRow);

        if (isExpanded && Array.isArray(act.subActivities) && act.subActivities.length > 0) {
          const subContainer = document.createElement('div');
          subContainer.className = 'list-theme-subrows';

          act.subActivities.forEach((sub, idx) => {
            const subWeekObj = lookupWeek(actTerm, sub.week);
            const subWeekInterval = subWeekObj ? subWeekObj.intervalText : '';
            const exactDateShort = sub.exactDate
              ? window.DateUtils.formatExactDateShort(sub.exactDate)
              : '';

            const subAttCount = Array.isArray(sub.attachments) ? sub.attachments.length : 0;
            const subAttHtml =
              subAttCount > 0
                ? `<span class="list-attachment-badge" title="${subAttCount} bifogad(e) fil(er)">${getPaperclipSvg(
                    12
                  )} ${subAttCount} ${subAttCount === 1 ? 'fil' : 'filer'}</span>`
                : '';

            let subCheckHtml = '';
            if (Array.isArray(sub.checklist) && sub.checklist.length > 0) {
              const done = sub.checklist.filter((c) => c.completed).length;
              subCheckHtml = `<span class="list-category-tag" style="background: var(--orange-50); color: var(--orange-800); border: 1px solid var(--orange-200);">Checklista: ${done}/${sub.checklist.length} ✓</span>`;
            }

            const subRowBtn = document.createElement('button');
            subRowBtn.type = 'button';
            subRowBtn.className = 'list-subactivity-row';
            subRowBtn.innerHTML = `
              <div>
                <span class="subrow-step-pill">Del ${idx + 1} • V. ${sub.week}</span>
              </div>
              <div>
                ${
                  exactDateShort
                    ? `<span class="exact-date-pill" style="margin:0;">📅 ${escapeHtml(
                        exactDateShort
                      )}</span>`
                    : `<span class="list-date-interval" style="font-size:0.86rem;">${escapeHtml(
                        subWeekInterval
                      )}</span>`
                }
              </div>
              <div class="list-title-group">
                <div class="list-title-line">
                  <span style="font-weight:700; color:var(--text-primary); font-size:0.98rem;">${escapeHtml(
                    sub.title
                  )}</span>
                  ${subAttHtml}
                  ${subCheckHtml}
                </div>
                ${
                  sub.description
                    ? `<span class="list-desc-preview" style="font-size:0.84rem;">${escapeHtml(
                        sub.description
                      )}</span>`
                    : ''
                }
              </div>
              <div class="list-responsible" style="font-size:0.86rem;">
                ${escapeHtml(sub.responsible || act.responsible || 'Ej angiven')}
              </div>
              <div>
                <span class="subrow-open-hint">Visa i kort ›</span>
              </div>
            `;

            subRowBtn.addEventListener('click', () => {
              openActivityModal(act.id, idx);
            });

            subContainer.appendChild(subRowBtn);
          });

          themeGroup.appendChild(subContainer);
        }

        els.listViewContainer.appendChild(themeGroup);
        return;
      }

      // --- FALL B: Vanlig enskild aktivitet ---
      const execInterval = execWeekObj ? execWeekObj.intervalText : '–';
      const exactShort = act.exactDate
        ? window.DateUtils.formatExactDateShort(act.exactDate)
        : '';

      const singleAttCount = window.DataService.files.getTotalAttachmentCount(act);
      const singleAttHtml =
        singleAttCount > 0
          ? `<span class="list-attachment-badge" title="${singleAttCount} bifogad(e) fil(er)">${getPaperclipSvg(
              13
            )} ${singleAttCount} ${singleAttCount === 1 ? 'fil' : 'filer'}</span>`
          : '';

      let checklistTagHtml = '';
      if (Array.isArray(act.checklist) && act.checklist.length > 0) {
        const done = act.checklist.filter((c) => c.completed).length;
        checklistTagHtml = `<span class="list-category-tag" style="background: var(--orange-50); color: var(--orange-800); border: 1px solid var(--orange-200);">Checklista: ${done}/${act.checklist.length} ✓</span>`;
      }

      const listStatusHtml =
        act.status === 'completed'
          ? '<span class="list-status-pill status-completed">✓ Genomförd</span>'
          : act.status === 'in_progress'
          ? '<span class="list-status-pill status-in_progress">Pågår</span>'
          : '';

      const rowCard = document.createElement('button');
      rowCard.type = 'button';
      rowCard.className = `list-activity-row has-label-theme label-theme-${
        labelMeta.id
      } ${isMainExecution ? '' : 'row-cat-other'}`;

      rowCard.innerHTML = `
        <div class="list-col-week">
          <span class="list-week-badge">V. ${act.executionWeek}</span>
        </div>
        <div class="list-col-dates">
          <div style="display:flex; flex-direction:column; gap:0.2rem;">
            <span class="list-date-interval">${escapeHtml(execInterval)}</span>
            ${
              exactShort
                ? `<span class="exact-date-pill" style="margin:0;">📅 ${escapeHtml(
                    exactShort
                  )}</span>`
                : ''
            }
          </div>
        </div>
        <div class="list-col-title list-title-group">
          <div class="list-title-line">
            <span class="list-activity-title">${escapeHtml(act.title)}</span>
            ${labelPillHtml}
            ${listStatusHtml}
            <span class="list-category-tag ${isMainExecution ? 'tag-blue' : ''}">${escapeHtml(
        rowName
      )}</span>
            ${singleAttHtml}
            ${checklistTagHtml}
          </div>
          ${
            act.description
              ? `<span class="list-desc-preview">${escapeHtml(act.description)}</span>`
              : ''
          }
        </div>
        <div class="list-col-resp">
          <span class="list-responsible">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            ${escapeHtml(act.responsible || 'Ej angiven')}
          </span>
        </div>
        <div class="list-col-plan">
          ${planHtml}
        </div>
      `;

      rowCard.addEventListener('click', () => openActivityModal(act.id, 0));
      els.listViewContainer.appendChild(rowCard);
    };

    if (term === 'full') {
      const htList = filteredActivities.filter((a) => a.term !== 'vt');
      const vtList = filteredActivities.filter((a) => a.term === 'vt');

      const appendTermSection = (termKey, headingText, list) => {
        const headerEl = document.createElement('div');
        headerEl.className = `list-term-section-header${termKey === 'vt' ? ' is-vt' : ''}`;
        headerEl.innerHTML = `
          <h3 class="list-term-section-title">${escapeHtml(headingText)}</h3>
          <span class="list-term-section-count">${list.length} ${
          list.length === 1 ? 'aktivitet' : 'aktiviteter'
        }</span>
        `;
        els.listViewContainer.appendChild(headerEl);
        if (list.length === 0) {
          const noneEl = document.createElement('div');
          noneEl.className = 'checklist-empty-msg';
          noneEl.textContent = 'Inga aktiviteter matchar urvalet för denna termin.';
          els.listViewContainer.appendChild(noneEl);
        } else {
          list.forEach(renderActivityListItem);
        }
      };

      appendTermSection('ht', `Hösttermin ${htYear}`, htList);
      appendTermSection('vt', `Vårtermin ${vtYear}`, vtList);
    } else {
      filteredActivities.forEach(renderActivityListItem);
    }
  }

  // =========================================================================
  // MODAL 1: Aktivitetskort (Visa i Läsläge / Skapa & Redigera i Redigeringsläge)
  // =========================================================================

  function getActiveTermWeeks() {
    const plan = getModalPlan();
    const modalTerm = appState.currentModalTermDraft === 'vt' ? 'vt' : 'ht';
    if (!plan) {
      return window.DateUtils.generateTermWeeks(modalTerm, 2026).weeks;
    }
    return getTermWeekDataForPlan(plan, modalTerm).weeks.filter((w) => !w.isDivider);
  }

  function getStatusMeta(statusId) {
    if (window.DataService && window.DataService.getActivityStatusById) {
      return window.DataService.getActivityStatusById(statusId);
    }
    return { id: 'planned', name: 'Planerad' };
  }

  function updateModalHeaderStatusBadge(statusId) {
    if (!els.modalStatusBadge) return;
    const meta = getStatusMeta(statusId);
    els.modalStatusBadge.textContent =
      meta.id === 'completed' ? `✓ ${meta.name}` : meta.name;
    els.modalStatusBadge.className = `badge status-badge status-${meta.id}`;
  }

  function renderStatusPicker(selectedStatusId) {
    if (!els.activityStatusPicker) return;
    const statuses = window.DataService?.ACTIVITY_STATUSES || [
      { id: 'planned', name: 'Planerad' },
      { id: 'in_progress', name: 'Pågår' },
      { id: 'completed', name: 'Genomförd' }
    ];
    const activeId = getStatusMeta(selectedStatusId).id;
    appState.selectedStatusDraft = activeId;
    if (els.inputActStatus) {
      els.inputActStatus.value = activeId;
    }
    updateModalHeaderStatusBadge(activeId);
    if (els.lessonsCompletedHint) {
      els.lessonsCompletedHint.hidden = activeId !== 'completed';
    }

    els.activityStatusPicker.innerHTML = '';
    statuses.forEach((st) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `status-picker-btn status-${st.id} ${
        st.id === activeId ? 'is-selected' : ''
      }`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(st.id === activeId));
      btn.textContent = st.id === 'completed' ? `✓ ${st.name}` : st.name;
      btn.addEventListener('click', () => {
        appState.selectedStatusDraft = st.id;
        if (els.inputActStatus) {
          els.inputActStatus.value = st.id;
        }
        renderStatusPicker(st.id);
      });
      els.activityStatusPicker.appendChild(btn);
    });
  }

  /**
   * Renderar skrivskyddad checklista + tunn framstegsindikator i Läsläget (A2).
   * Döljer hela sektionen om aktiviteten/delaktiviteten har 0 punkter.
   */
  function renderReadOnlyChecklist(items, sectionEl, counterEl, progressEl, listEl) {
    if (!sectionEl || !listEl) return;
    const safeItems = Array.isArray(items) ? items : [];
    if (safeItems.length === 0) {
      sectionEl.hidden = true;
      listEl.innerHTML = '';
      return;
    }

    const doneCount = safeItems.filter((i) => i.completed).length;
    const pct = Math.round((doneCount / safeItems.length) * 100);
    if (counterEl) {
      counterEl.textContent = `${doneCount}/${safeItems.length} klara`;
    }
    if (progressEl) {
      progressEl.style.width = `${pct}%`;
    }

    listEl.innerHTML = '';
    safeItems.forEach((item) => {
      const li = document.createElement('li');
      li.className = `read-checklist-item ${item.completed ? 'is-completed' : ''}`;
      const assigneeHtml = item.assignee
        ? `<span class="read-check-assignee">${escapeHtml(item.assignee)}</span>`
        : '';
      li.innerHTML = `
        <span class="read-check-left">
          <span class="read-check-icon ${item.completed ? 'is-done' : 'is-todo'}" aria-hidden="true">${
        item.completed ? '✓' : ''
      }</span>
          <span class="read-check-text">${escapeHtml(item.text)}</span>
        </span>
        ${assigneeHtml}
      `;
      listEl.appendChild(li);
    });

    sectionEl.hidden = false;
  }

  function renderConflictWarningBox(containerEl, warnings) {
    if (!containerEl) return;
    if (!Array.isArray(warnings) || warnings.length === 0) {
      containerEl.hidden = true;
      containerEl.innerHTML = '';
      return;
    }

    containerEl.innerHTML = warnings
      .map(
        (w) => `
        <div class="calendar-conflict-warning-item">
          <svg class="calendar-conflict-warning-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
            <line x1="12" y1="9" x2="12" y2="13"></line>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
          <span>${escapeHtml(w.message)}</span>
        </div>
      `
      )
      .join('');
    containerEl.hidden = false;
  }

  /**
   * Kontrollerar live om vald vecka eller exakt datum i redigeringsläget krockar med
   * skolans lov, studiedagar eller svensk röd dag (C1). Blockerar aldrig sparande.
   */
  function updateActivityCalendarWarnings() {
    if (!window.SchoolCalendar || !window.DataService.calendar) return;
    const plan = getModalPlan();
    if (!plan) return;

    const calConfig = window.DataService.calendar.getCalendar(
      plan.schoolId,
      plan.academicYear
    );
    const weeks = getActiveTermWeeks();

    const mainWarnings = window.SchoolCalendar.checkActivityConflicts({
      calendarConfig: calConfig,
      weeks,
      isMultiActivity: appState.isMultiActivityDraft,
      executionWeek: Number(els.selectActExecWeek?.value),
      endWeek: appState.isMultiActivityDraft
        ? Number(els.selectActEndWeek?.value)
        : Number(els.selectActExecWeek?.value),
      exactDate: appState.isMultiActivityDraft ? '' : els.inputActExactDate?.value || ''
    });
    renderConflictWarningBox(els.activityCalendarWarning, mainWarnings);

    if (appState.isMultiActivityDraft) {
      const subWarnings = window.SchoolCalendar.checkSubActivityConflicts({
        calendarConfig: calConfig,
        weeks,
        week: Number(els.selectSubWeek?.value),
        exactDate: els.inputSubExactDate?.value || ''
      });
      renderConflictWarningBox(els.subCalendarWarning, subWarnings);
    } else if (els.subCalendarWarning) {
      els.subCalendarWarning.hidden = true;
      els.subCalendarWarning.innerHTML = '';
    }
  }

  function populateActivityModalSelects(
    term,
    year,
    selectedRowId,
    selectedExecWeek,
    selectedEndWeek,
    selectedPlanWeek
  ) {
    const planId = getModalPlanId();
    if (!planId) return;
    const plan = getModalPlan();
    const selectableRows = window.DataService.plans.getSelectableRowsForPlan(planId);
    const { weeks } = plan
      ? getTermWeekDataForPlan(plan, term)
      : window.DateUtils.generateTermWeeks(term, year);

    // Placering / Rad
    els.selectActRow.innerHTML = '';
    selectableRows.forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = r.name;
      if (r.id === selectedRowId) opt.selected = true;
      els.selectActRow.appendChild(opt);
    });

    // Genomförandevecka / Startvecka
    els.selectActExecWeek.innerHTML = '';
    weeks.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = String(w.weekNumber);
      opt.textContent = `V. ${w.weekNumber} (${w.intervalText}) – ${w.monthName}`;
      if (w.weekNumber === Number(selectedExecWeek)) opt.selected = true;
      els.selectActExecWeek.appendChild(opt);
    });

    // Slutvecka (för Tema/Flerveckorsevent)
    populateEndWeekSelect(
      weeks,
      Number(selectedExecWeek),
      Number(selectedEndWeek || selectedExecWeek)
    );

    // Vecka för planeringsstart
    els.selectActPlanWeek.innerHTML = '';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'Ingen planeringsvecka (visas ej på "Planera")';
    els.selectActPlanWeek.appendChild(noneOpt);

    weeks.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = String(w.weekNumber);
      opt.textContent = `V. ${w.weekNumber} (${w.intervalText}) – ${w.monthName}`;
      if (selectedPlanWeek && w.weekNumber === Number(selectedPlanWeek)) {
        opt.selected = true;
      }
      els.selectActPlanWeek.appendChild(opt);
    });

    if (weeks.length > 0) {
      els.inputActExactDate.min = weeks[0].mondayISO;
      els.inputActExactDate.max = weeks[weeks.length - 1].sundayISO;
    }
  }

  function populateEndWeekSelect(weeks, startWeek, selectedEndWeek) {
    els.selectActEndWeek.innerHTML = '';
    const targetEnd = Math.max(startWeek, selectedEndWeek || startWeek);
    weeks.forEach((w) => {
      if (w.weekNumber >= startWeek) {
        const opt = document.createElement('option');
        opt.value = String(w.weekNumber);
        opt.textContent =
          w.weekNumber === startWeek
            ? `V. ${w.weekNumber} (${w.intervalText}) – Samma vecka`
            : `V. ${w.weekNumber} (${w.intervalText}) – ${w.monthName}`;
        if (w.weekNumber === targetEnd) opt.selected = true;
        els.selectActEndWeek.appendChild(opt);
      }
    });
  }

  function renderSingleWeekdayPills() {
    const weeks = getActiveTermWeeks();
    const execWeek = Number(els.selectActExecWeek.value);
    const weekObj = weeks.find((w) => w.weekNumber === execWeek);
    els.singleWeekdayPills.innerHTML = '';
    if (!weekObj) return;

    const days = window.DateUtils.getDaysOfWeekObject(weekObj);
    const currentVal = els.inputActExactDate.value;

    days.slice(0, 5).forEach((d) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `weekday-pill-btn ${currentVal === d.iso ? 'active' : ''}`;
      pill.textContent = d.shortLabel;
      pill.addEventListener('click', () => {
        els.inputActExactDate.value = d.iso;
        renderSingleWeekdayPills();
        updateActivityCalendarWarnings();
      });
      els.singleWeekdayPills.appendChild(pill);
    });
  }

  function handleExecWeekChange() {
    const weeks = getActiveTermWeeks();
    const newStartWeek = Number(els.selectActExecWeek.value);
    const currentEndWeek = Number(els.selectActEndWeek.value) || newStartWeek;
    populateEndWeekSelect(weeks, newStartWeek, Math.max(newStartWeek, currentEndWeek));

    if (els.inputActExactDate.value) {
      const info = window.DateUtils.getWeekInfoFromISODate(els.inputActExactDate.value);
      if (!info || info.weekNumber !== newStartWeek) {
        els.inputActExactDate.value = '';
      }
    }
    renderSingleWeekdayPills();

    if (appState.isMultiActivityDraft) {
      clampSubActivitiesToSpan();
      renderSubactivityEditor();
    }
    updateActivityCalendarWarnings();
  }

  function handleEndWeekChange() {
    if (appState.isMultiActivityDraft) {
      clampSubActivitiesToSpan();
      renderSubactivityEditor();
    }
    updateActivityCalendarWarnings();
  }

  function handleSingleExactDateChange() {
    const val = els.inputActExactDate.value;
    if (!val) {
      renderSingleWeekdayPills();
      updateActivityCalendarWarnings();
      return;
    }
    const info = window.DateUtils.getWeekInfoFromISODate(val);
    if (info) {
      const weeks = getActiveTermWeeks();
      const matchingWeek = weeks.find((w) => w.weekNumber === info.weekNumber);
      if (matchingWeek) {
        els.selectActExecWeek.value = String(matchingWeek.weekNumber);
      }
    }
    renderSingleWeekdayPills();
    updateActivityCalendarWarnings();
  }

  function handleMultiActivityToggle() {
    const isChecked = els.chkIsMultiActivity.checked;
    appState.isMultiActivityDraft = isChecked;

    const startWeek = Number(els.selectActExecWeek.value) || 36;
    const weeks = getActiveTermWeeks();
    const currentEndWeek = Number(els.selectActEndWeek.value) || startWeek;
    populateEndWeekSelect(weeks, startWeek, currentEndWeek);

    if (isChecked && appState.draftSubActivities.length === 0) {
      appState.draftSubActivities = [
        {
          id: 'sub-' + Date.now() + '-1',
          title: 'Delaktivitet 1 (t.ex. Uppstart)',
          week: startWeek,
          exactDate: els.inputActExactDate.value || '',
          responsible: els.inputActResponsible.value.trim(),
          description: '',
          checklist: appState.draftChecklist.map((c) => ({ ...c })),
          attachments: appState.draftAttachments.map((a) => ({ ...a }))
        },
        {
          id: 'sub-' + Date.now() + '-2',
          title: 'Delaktivitet 2 (t.ex. Avslutning)',
          week: Number(els.selectActEndWeek.value) || startWeek,
          exactDate: '',
          responsible: els.inputActResponsible.value.trim(),
          description: '',
          checklist: [],
          attachments: []
        }
      ];
      appState.activeSubIndex = 0;
    } else if (!isChecked && appState.draftAttachments.length === 0 && appState.draftSubActivities.length > 0) {
      // Om man bockar ur Tema-rutan och har lagt in filer på delaktiviteter, behåll dem på aktiviteten
      const mergedAtts = [];
      appState.draftSubActivities.forEach((sub) => {
        if (Array.isArray(sub.attachments)) {
          sub.attachments.forEach((att) => mergedAtts.push({ ...att }));
        }
      });
      if (mergedAtts.length > 0) {
        appState.draftAttachments = mergedAtts;
      }
    }

    updateEditFormVisibilityForMode();
  }

  function updateEditFormVisibilityForMode() {
    const isMulti = appState.isMultiActivityDraft;

    els.modalTypeBadge.hidden = !isMulti;
    els.groupEndWeek.hidden = !isMulti;
    els.groupSingleExactDate.hidden = isMulti;
    els.editSubactivitiesSection.hidden = !isMulti;

    els.labelActTitle.textContent = isMulti
      ? 'Huvudrubrik för temat / eventet *'
      : 'Rubrik (Aktivitetens namn) *';
    els.labelExecWeekText.textContent = isMulti
      ? 'Från vecka (Startvecka) *'
      : 'Genomförandevecka *';
    els.labelActResponsible.textContent = isMulti
      ? 'Övergripande ansvarig för temat'
      : 'Ansvarig för planering';
    els.labelActDescription.textContent = isMulti
      ? 'Övergripande beskrivning av temat'
      : 'Beskrivning';

    if (isMulti) {
      renderEditSubactivityTabs();
      renderSubactivityEditor();
    } else {
      renderSingleWeekdayPills();
    }

    updateAttachmentsHeaderForMode();
    renderModalAttachments();
    updateChecklistHeaderForMode();
    renderModalChecklist();
    updateActivityCalendarWarnings();
  }

  function updateAttachmentsHeaderForMode() {
    if (appState.isMultiActivityDraft && appState.draftSubActivities[appState.activeSubIndex]) {
      const sub = appState.draftSubActivities[appState.activeSubIndex];
      els.attachmentsHeadingText.textContent = `Bifogade filer för: ${
        sub.title || `Delaktivitet ${appState.activeSubIndex + 1}`
      }`;
      els.attachmentsSubtitleText.textContent =
        'Filerna kopplas till den valda delaktiviteten i temat. Växla flik ovan för att bifoga filer till en annan delaktivitet.';
    } else {
      els.attachmentsHeadingText.textContent = 'Bifogade filer – Dokument & bilagor';
      els.attachmentsSubtitleText.textContent =
        'Bifoga t.ex. informationsbrev, schema, bilder eller PDF-dokument. Alla inloggade på skolan kan förhandsgranska och ladda ner filerna.';
    }
  }

  function updateChecklistHeaderForMode() {
    if (appState.isMultiActivityDraft && appState.draftSubActivities[appState.activeSubIndex]) {
      const sub = appState.draftSubActivities[appState.activeSubIndex];
      els.checklistHeadingText.textContent = `Checklista för: ${
        sub.title || `Delaktivitet ${appState.activeSubIndex + 1}`
      }`;
    } else {
      els.checklistHeadingText.textContent = 'Checklista – Att göra inför aktiviteten';
    }
  }

  function clampSubActivitiesToSpan() {
    const startW = Number(els.selectActExecWeek.value);
    const endW = Number(els.selectActEndWeek.value) || startW;
    appState.draftSubActivities.forEach((sub) => {
      if (sub.week < startW) sub.week = startW;
      if (sub.week > endW) sub.week = endW;
    });
  }

  function renderEditSubactivityTabs() {
    els.editSubactivityTabs.innerHTML = '';
    appState.draftSubActivities.forEach((sub, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `subactivity-tab-btn ${
        idx === appState.activeSubIndex ? 'active' : ''
      }`;
      const dateStr = sub.exactDate
        ? ` • ${window.DateUtils.formatExactDateShort(sub.exactDate)}`
        : '';
      const attCount = Array.isArray(sub.attachments) ? sub.attachments.length : 0;
      const attBadgeHtml =
        attCount > 0
          ? `<span class="subactivity-tab-attach" title="${attCount} bifogad(e) fil(er)">${getPaperclipSvg(
              11
            )} ${attCount}</span>`
          : '';
      btn.innerHTML = `
        <span>${idx + 1}. ${escapeHtml(sub.title || `Delaktivitet ${idx + 1}`)}</span>
        <span class="subactivity-tab-meta">V. ${sub.week}${escapeHtml(dateStr)}</span>
        ${attBadgeHtml}
      `;
      btn.addEventListener('click', () => {
        syncCurrentSubactivityFromInputs();
        appState.activeSubIndex = idx;
        renderEditSubactivityTabs();
        renderSubactivityEditor();
        updateAttachmentsHeaderForMode();
        renderModalAttachments();
        updateChecklistHeaderForMode();
        renderModalChecklist();
      });
      els.editSubactivityTabs.appendChild(btn);
    });
  }

  function renderSubactivityEditor() {
    const sub = appState.draftSubActivities[appState.activeSubIndex];
    if (!sub) return;

    els.editSubBadgeLabel.textContent = `Delaktivitet ${appState.activeSubIndex + 1} av ${
      appState.draftSubActivities.length
    }`;
    els.btnRemoveSubactivity.hidden = appState.draftSubActivities.length <= 1;

    els.inputSubTitle.value = sub.title || '';
    els.inputSubResponsible.value = sub.responsible || '';
    els.inputSubDescription.value = sub.description || '';

    const weeks = getActiveTermWeeks();
    const startW = Number(els.selectActExecWeek.value);
    const endW = Number(els.selectActEndWeek.value) || startW;

    els.selectSubWeek.innerHTML = '';
    const spanWeeks = weeks.filter((w) => w.weekNumber >= startW && w.weekNumber <= endW);
    spanWeeks.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = String(w.weekNumber);
      opt.textContent = `V. ${w.weekNumber} (${w.intervalText}) – ${w.monthName}`;
      if (w.weekNumber === Number(sub.week)) opt.selected = true;
      els.selectSubWeek.appendChild(opt);
    });

    if (spanWeeks.length > 0) {
      els.inputSubExactDate.min = spanWeeks[0].mondayISO;
      els.inputSubExactDate.max = spanWeeks[spanWeeks.length - 1].sundayISO;
    }

    els.inputSubExactDate.value = sub.exactDate || '';
    renderSubWeekdayPills();
    updateActivityCalendarWarnings();
  }

  function renderSubWeekdayPills() {
    const weeks = getActiveTermWeeks();
    const subWeek = Number(els.selectSubWeek.value);
    const weekObj = weeks.find((w) => w.weekNumber === subWeek);
    els.subWeekdayPills.innerHTML = '';
    if (!weekObj) return;

    const days = window.DateUtils.getDaysOfWeekObject(weekObj);
    const currentVal = els.inputSubExactDate.value;

    days.slice(0, 5).forEach((d) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `weekday-pill-btn ${currentVal === d.iso ? 'active' : ''}`;
      pill.textContent = d.shortLabel;
      pill.addEventListener('click', () => {
        els.inputSubExactDate.value = d.iso;
        syncCurrentSubactivityFromInputs();
        renderSubWeekdayPills();
        renderEditSubactivityTabs();
        updateActivityCalendarWarnings();
      });
      els.subWeekdayPills.appendChild(pill);
    });
  }

  function handleSubWeekChange() {
    const newSubWeek = Number(els.selectSubWeek.value);
    if (els.inputSubExactDate.value) {
      const info = window.DateUtils.getWeekInfoFromISODate(els.inputSubExactDate.value);
      if (!info || info.weekNumber !== newSubWeek) {
        els.inputSubExactDate.value = '';
      }
    }
    syncCurrentSubactivityFromInputs();
    renderSubWeekdayPills();
    renderEditSubactivityTabs();
    updateActivityCalendarWarnings();
  }

  function handleSubExactDateChange() {
    const val = els.inputSubExactDate.value;
    if (val) {
      const info = window.DateUtils.getWeekInfoFromISODate(val);
      if (info) {
        const startW = Number(els.selectActExecWeek.value);
        const endW = Number(els.selectActEndWeek.value) || startW;
        if (info.weekNumber >= startW && info.weekNumber <= endW) {
          els.selectSubWeek.value = String(info.weekNumber);
        }
      }
    }
    syncCurrentSubactivityFromInputs();
    renderSubWeekdayPills();
    renderEditSubactivityTabs();
    updateActivityCalendarWarnings();
  }

  function syncCurrentSubactivityFromInputs() {
    if (!appState.isMultiActivityDraft) return;
    const sub = appState.draftSubActivities[appState.activeSubIndex];
    if (!sub) return;
    sub.title = els.inputSubTitle.value;
    sub.responsible = els.inputSubResponsible.value;
    sub.week = Number(els.selectSubWeek.value) || Number(els.selectActExecWeek.value);
    sub.exactDate = els.inputSubExactDate.value || '';
    sub.description = els.inputSubDescription.value;
  }

  function handleAddSubactivity() {
    syncCurrentSubactivityFromInputs();
    const startW = Number(els.selectActExecWeek.value);
    const endW = Number(els.selectActEndWeek.value) || startW;
    const newIndex = appState.draftSubActivities.length + 1;

    appState.draftSubActivities.push({
      id: 'sub-' + Date.now() + '-' + newIndex,
      title: `Delaktivitet ${newIndex}`,
      week: endW,
      exactDate: '',
      responsible: els.inputActResponsible.value.trim(),
      description: '',
      checklist: [],
      attachments: []
    });

    appState.activeSubIndex = appState.draftSubActivities.length - 1;
    renderEditSubactivityTabs();
    renderSubactivityEditor();
    updateAttachmentsHeaderForMode();
    renderModalAttachments();
    updateChecklistHeaderForMode();
    renderModalChecklist();
    els.inputSubTitle.focus();
    els.inputSubTitle.select();
  }

  function handleRemoveCurrentSubactivity() {
    if (appState.draftSubActivities.length <= 1) return;
    const sub = appState.draftSubActivities[appState.activeSubIndex];
    if (
      window.confirm(`Vill du ta bort delaktiviteten "${sub?.title || 'denna delaktivitet'}"?`)
    ) {
      appState.draftSubActivities.splice(appState.activeSubIndex, 1);
      appState.activeSubIndex = Math.max(0, appState.activeSubIndex - 1);
      renderEditSubactivityTabs();
      renderSubactivityEditor();
      updateAttachmentsHeaderForMode();
      renderModalAttachments();
      updateChecklistHeaderForMode();
      renderModalChecklist();
    }
  }

  /**
   * Öppnar ett befintligt aktivitetskort (i Läsläge eller Redigeringsläge).
   * Kan öppnas både inifrån en planering och direkt ovanpå skolans startsida / Samlad skolvy
   * genom att skicka med `planIdOverride` (lagras i `appState.modalPlanId`).
   */
  function openActivityModal(activityId, initialSubIndex = 0, planIdOverride = null) {
    if (planIdOverride) {
      appState.modalPlanId = planIdOverride;
    } else if (!appState.modalPlanId) {
      appState.modalPlanId = appState.currentPlanId;
    }

    const planId = getModalPlanId();
    if (!planId) return;
    const activity = window.DataService.activities.getActivityById(planId, activityId);
    if (!activity) return;

    appState.currentModalActivityId = activity.id;
    appState.currentModalTermDraft = activity.term === 'vt' ? 'vt' : 'ht';
    appState.isMultiActivityDraft = Boolean(activity.isMultiActivity);
    appState.activeSubIndex = initialSubIndex || 0;

    const plan = getModalPlan();
    const term = activity.term === 'vt' ? 'vt' : 'ht';
    const year = getCalendarYearForPlan(plan, term);
    const { weeks } = plan
      ? getTermWeekDataForPlan(plan, term)
      : window.DateUtils.generateTermWeeks(term, year);
    const rows = window.DataService.plans.getRowsForPlan(planId);

    // Visa planeringskontext och knappen "Öppna i årsplaneringen →" när modalen öppnats ovanpå startsidan / Samlad skolvy
    const isOpenedOutsidePlan = Boolean(appState.modalPlanId && !appState.currentPlanId && plan);
    if (els.btnModalOpenInPlan) {
      els.btnModalOpenInPlan.hidden = !isOpenedOutsidePlan;
      if (isOpenedOutsidePlan) {
        els.btnModalOpenInPlan.title = `Öppna i ${plan.name} (${plan.academicYear})`;
      }
    }
    if (els.modalPlanContextBadge) {
      els.modalPlanContextBadge.hidden = !isOpenedOutsidePlan;
      if (isOpenedOutsidePlan) {
        els.modalPlanContextBadge.textContent = `📋 ${plan.name}`;
        els.modalPlanContextBadge.title = `Tillhör planeringen ${plan.name} (${plan.academicYear})`;
      }
    }

    const rowObj = rows.find((r) => r.id === activity.rowId);
    const rowName = rowObj ? rowObj.name : 'Att genomföra';

    const execWeekObj = weeks.find((w) => w.weekNumber === activity.executionWeek);
    const endWeekObj = activity.endWeek
      ? weeks.find((w) => w.weekNumber === activity.endWeek)
      : execWeekObj;
    const planWeekObj = activity.planningWeek
      ? weeks.find((w) => w.weekNumber === activity.planningWeek)
      : null;

    els.modalCategoryBadge.textContent = rowName;
    els.modalCategoryBadge.className =
      activity.rowId === 'genomforande' ? 'badge badge-blue' : 'badge badge-neutral';
    els.modalTypeBadge.hidden = !activity.isMultiActivity;
    if (activity.isMultiActivity) {
      els.modalTypeBadge.textContent = `Tema • ${activity.subActivities?.length || 0} delaktiviteter`;
    }
    els.modalTermBadge.textContent =
      term === 'ht' ? `Hösttermin ${year}` : `Vårtermin ${year}`;

    const activityLabelId = getLabelMeta(activity.labelId).id;
    updateModalHeaderLabelBadge(activityLabelId);
    updateModalHeaderStatusBadge(activity.status || 'planned');

    if (els.activityModal) {
      els.activityModal.classList.toggle('is-edit-layout', appState.isEditMode);
    }

    if (!appState.isEditMode) {
      // --- LÄSLÄGE (Status, Lärdomar till nästa år & skrivskyddad checklista!) ---
      els.activityReadView.hidden = false;
      els.activityEditForm.hidden = true;

      els.readActivityTitle.textContent = activity.title;

      if (activity.isMultiActivity) {
        els.readExecLabel.textContent = 'Temaperiod (Veckor)';
        if (activity.endWeek && activity.endWeek > activity.executionWeek) {
          const startD = execWeekObj ? execWeekObj.intervalText.split('–')[0] : '';
          const endD = endWeekObj ? endWeekObj.intervalText.split('–')[1] : '';
          els.readExecutionWeek.textContent = `V. ${activity.executionWeek}–${activity.endWeek} (${startD}–${endD})`;
        } else {
          els.readExecutionWeek.textContent = execWeekObj
            ? `V. ${activity.executionWeek} (${execWeekObj.intervalText})`
            : `V. ${activity.executionWeek}`;
        }
        els.readExactDateBadge.hidden = true;
        els.readDescHeading.textContent = 'Övergripande beskrivning av temat';
      } else {
        els.readExecLabel.textContent = 'Genomförandevecka';
        els.readExecutionWeek.textContent = execWeekObj
          ? `V. ${activity.executionWeek} (${execWeekObj.intervalText})`
          : `V. ${activity.executionWeek}`;

        if (activity.exactDate) {
          els.readExactDateBadge.textContent = `📅 Exakt datum: ${window.DateUtils.formatExactDateLong(
            activity.exactDate
          )}`;
          els.readExactDateBadge.hidden = false;
        } else {
          els.readExactDateBadge.hidden = true;
        }
        els.readDescHeading.textContent = 'Beskrivning';
      }

      els.readPlanningWeek.textContent = activity.planningWeek
        ? planWeekObj
          ? `V. ${activity.planningWeek} (${planWeekObj.intervalText})`
          : `V. ${activity.planningWeek}`
        : 'Ingen planeringsvecka angiven';

      els.readRowName.textContent = rowName;
      els.readResponsible.textContent = activity.responsible || 'Ej angiven';
      els.readDescription.textContent =
        activity.description || 'Ingen ytterligare beskrivning angiven.';

      // Lärdomar till nästa år (B2 – syns för alla i läsläge om text finns, helt dold om tom)
      const lessonsText = String(activity.lessonsLearned || '').trim();
      if (els.readLessonsSection && els.readLessonsText) {
        if (lessonsText) {
          els.readLessonsText.textContent = lessonsText;
          els.readLessonsSection.hidden = false;
        } else {
          els.readLessonsText.textContent = '';
          els.readLessonsSection.hidden = true;
        }
      }

      // Skrivskyddad checklista i läsläge (A2 – för enskild aktivitet; dold om 0 punkter)
      if (!activity.isMultiActivity) {
        renderReadOnlyChecklist(
          activity.checklist,
          els.readChecklistSection,
          els.readChecklistCounter,
          els.readChecklistProgressBar,
          els.readChecklistList
        );
      } else if (els.readChecklistSection) {
        els.readChecklistSection.hidden = true;
        if (els.readChecklistList) els.readChecklistList.innerHTML = '';
      }

      // Bifogade filer på aktiviteten i läsläge
      const directAttachments = Array.isArray(activity.attachments)
        ? activity.attachments
        : [];
      if (directAttachments.length > 0) {
        els.readAttachmentsSection.hidden = false;
        els.readAttachmentsCountPill.textContent = `${directAttachments.length} ${
          directAttachments.length === 1 ? 'fil' : 'filer'
        }`;
        renderAttachmentCardsIntoContainer(
          els.readAttachmentsList,
          directAttachments,
          false
        );
      } else {
        els.readAttachmentsSection.hidden = true;
        els.readAttachmentsList.innerHTML = '';
      }

      if (
        activity.isMultiActivity &&
        Array.isArray(activity.subActivities) &&
        activity.subActivities.length > 0
      ) {
        els.readSubactivitiesSection.hidden = false;
        renderReadSubactivityView(activity, weeks);
      } else {
        els.readSubactivitiesSection.hidden = true;
      }
    } else {
      // --- REDIGERINGSLÄGE (Tvåkolumnslayout: Formulär + Flikar + Checklista & Bilagor) ---
      els.activityReadView.hidden = true;
      els.activityEditForm.hidden = false;
      if (els.createTemplateBar) els.createTemplateBar.hidden = true;
      if (els.groupActTerm) els.groupActTerm.hidden = true;
      els.activityModalTitle.textContent = activity.isMultiActivity
        ? 'Redigera tema / flerveckorsevent'
        : 'Redigera aktivitet';
      els.btnDeleteActivity.hidden = false;
      els.btnOpenCopyActivity.hidden = false;
      if (els.btnOpenSaveTemplate) els.btnOpenSaveTemplate.hidden = false;

      els.chkIsMultiActivity.checked = Boolean(activity.isMultiActivity);
      renderLabelPicker(activityLabelId);
      renderStatusPicker(activity.status || 'planned');

      populateActivityModalSelects(
        term,
        year,
        activity.rowId,
        activity.executionWeek,
        activity.endWeek || activity.executionWeek,
        activity.planningWeek
      );

      els.inputActTitle.value = activity.title;
      els.inputActResponsible.value = activity.responsible || '';
      els.inputActExactDate.value = activity.exactDate || '';
      els.inputActDescription.value = activity.description || '';
      if (els.inputActLessons) {
        els.inputActLessons.value = activity.lessonsLearned || '';
      }

      appState.draftChecklist = Array.isArray(activity.checklist)
        ? activity.checklist.map((c) => ({ ...c }))
        : [];

      appState.draftAttachments = Array.isArray(activity.attachments)
        ? activity.attachments.map((a) => ({ ...a }))
        : [];

      appState.draftSubActivities = Array.isArray(activity.subActivities)
        ? activity.subActivities.map((sub) => ({
            ...sub,
            checklist: Array.isArray(sub.checklist)
              ? sub.checklist.map((c) => ({ ...c }))
              : [],
            attachments: Array.isArray(sub.attachments)
              ? sub.attachments.map((a) => ({ ...a }))
              : []
          }))
        : [];

      if (appState.activeSubIndex >= appState.draftSubActivities.length) {
        appState.activeSubIndex = 0;
      }

      els.inputNewCheckText.value = '';
      els.inputNewCheckAssignee.value = '';
      updateEditFormVisibilityForMode();
    }

    els.activityModalBackdrop.hidden = false;
    syncBodyScrollLock();
  }

  function renderReadSubactivityView(activity, weeks) {
    const subs = activity.subActivities || [];
    if (appState.activeSubIndex >= subs.length) {
      appState.activeSubIndex = 0;
    }

    els.readSubactivityTabs.innerHTML = '';
    subs.forEach((sub, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `subactivity-tab-btn ${
        idx === appState.activeSubIndex ? 'active' : ''
      }`;
      const dateStr = sub.exactDate
        ? ` • ${window.DateUtils.formatExactDateShort(sub.exactDate)}`
        : '';
      const subAttCount = Array.isArray(sub.attachments) ? sub.attachments.length : 0;
      const subAttBadge =
        subAttCount > 0
          ? `<span class="subactivity-tab-attach" title="${subAttCount} bifogad(e) fil(er)">${getPaperclipSvg(
              11
            )} ${subAttCount}</span>`
          : '';
      btn.innerHTML = `
        <span>${idx + 1}. ${escapeHtml(sub.title)}</span>
        <span class="subactivity-tab-meta">V. ${sub.week}${escapeHtml(dateStr)}</span>
        ${subAttBadge}
      `;
      btn.addEventListener('click', () => {
        appState.activeSubIndex = idx;
        renderReadSubactivityView(activity, weeks);
      });
      els.readSubactivityTabs.appendChild(btn);
    });

    const activeSub = subs[appState.activeSubIndex];
    if (!activeSub) return;

    const subWeekObj = weeks.find((w) => w.weekNumber === Number(activeSub.week));
    els.readSubStepLabel.textContent = `Delaktivitet ${appState.activeSubIndex + 1} av ${
      subs.length
    }`;
    els.readSubTitle.textContent = activeSub.title;
    els.readSubWeekBadge.textContent = subWeekObj
      ? `V. ${activeSub.week} (${subWeekObj.intervalText})`
      : `V. ${activeSub.week}`;

    if (activeSub.exactDate) {
      els.readSubDateBadge.textContent = `📅 ${window.DateUtils.formatExactDateLong(
        activeSub.exactDate
      )}`;
      els.readSubDateBadge.hidden = false;
    } else {
      els.readSubDateBadge.hidden = true;
    }

    els.readSubResponsible.textContent =
      activeSub.responsible || activity.responsible || 'Ej angiven';
    els.readSubDescription.textContent =
      activeSub.description || 'Ingen beskrivning angiven för denna delaktivitet.';

    // Skrivskyddad checklista för vald delaktivitet i läsläge (A2 – dold om 0 punkter)
    if (els.readSubChecklistHeading) {
      els.readSubChecklistHeading.textContent = `Checklista för: ${activeSub.title}`;
    }
    renderReadOnlyChecklist(
      activeSub.checklist,
      els.readSubChecklistSection,
      els.readSubChecklistCounter,
      els.readSubChecklistProgressBar,
      els.readSubChecklistList
    );

    // Bifogade filer för den valda delaktiviteten i läsläge
    const subAttachments = Array.isArray(activeSub.attachments)
      ? activeSub.attachments
      : [];
    if (subAttachments.length > 0) {
      els.readSubAttachmentsSection.hidden = false;
      els.readSubAttachmentsHeading.textContent = `Bifogade filer för: ${activeSub.title}`;
      els.readSubAttachmentsCount.textContent = `${subAttachments.length} ${
        subAttachments.length === 1 ? 'fil' : 'filer'
      }`;
      renderAttachmentCardsIntoContainer(
        els.readSubAttachmentsList,
        subAttachments,
        false
      );
    } else {
      els.readSubAttachmentsSection.hidden = true;
      els.readSubAttachmentsList.innerHTML = '';
    }
  }

  function handleModalTermSelectChange() {
    const plan = getModalPlan();
    if (!plan || !els.selectActTerm) return;
    const newTerm = els.selectActTerm.value === 'vt' ? 'vt' : 'ht';
    appState.currentModalTermDraft = newTerm;

    const year = getCalendarYearForPlan(plan, newTerm);
    const { weeks } = getTermWeekDataForPlan(plan, newTerm);
    const realWeeks = weeks.filter((w) => !w.isDivider);
    const defaultExec =
      realWeeks[Math.min(4, Math.max(0, realWeeks.length - 1))]?.weekNumber ||
      (newTerm === 'vt' ? 6 : 36);

    els.modalTermBadge.textContent =
      newTerm === 'ht' ? `Hösttermin ${year}` : `Vårtermin ${year}`;

    const currentRowId = els.selectActRow.value || 'genomforande';
    populateActivityModalSelects(newTerm, year, currentRowId, defaultExec, defaultExec, '');
    els.inputActExactDate.value = '';
    if (appState.isMultiActivityDraft) {
      clampSubActivitiesToSpan();
      renderSubactivityEditor();
    } else {
      renderSingleWeekdayPills();
    }
    updateActivityCalendarWarnings();
  }

  function openCreateActivityModal(prefill = {}) {
    if (!appState.isEditMode) {
      openPinModal();
      return;
    }
    const plan = getActivePlan();
    if (!plan) return;

    appState.modalPlanId = plan.id;
    appState.currentModalActivityId = null;
    appState.isMultiActivityDraft = false;
    appState.activeSubIndex = 0;
    if (els.btnModalOpenInPlan) els.btnModalOpenInPlan.hidden = true;
    if (els.modalPlanContextBadge) els.modalPlanContextBadge.hidden = true;

    const term =
      prefill.term === 'vt'
        ? 'vt'
        : prefill.term === 'ht'
        ? 'ht'
        : plan.selectedTerm === 'vt'
        ? 'vt'
        : 'ht';
    appState.currentModalTermDraft = term;

    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(plan.academicYear, 2026);
    const year = term === 'vt' ? vtYear : htYear;
    const { weeks } = getTermWeekDataForPlan(plan, term);

    const defaultRowId = prefill.rowId || 'genomforande';
    const defaultExecWeek =
      prefill.executionWeek || weeks[Math.min(4, weeks.length - 1)]?.weekNumber || 36;

    // Visa HT/VT-väljare när "Hela läsåret" är aktivt så att läraren fritt kan välja termin
    if (els.groupActTerm && els.selectActTerm) {
      const showTermPicker = plan.selectedTerm === 'full';
      els.groupActTerm.hidden = !showTermPicker;
      els.selectActTerm.innerHTML = `
        <option value="ht">Hösttermin ${htYear} (HT)</option>
        <option value="vt">Vårtermin ${vtYear} (VT)</option>
      `;
      els.selectActTerm.value = term;
    }

    els.modalCategoryBadge.textContent = 'Ny aktivitet';
    els.modalCategoryBadge.className = 'badge badge-orange';
    els.modalTypeBadge.hidden = true;
    els.modalTermBadge.textContent =
      term === 'ht' ? `Hösttermin ${year}` : `Vårtermin ${year}`;

    els.activityReadView.hidden = true;
    els.activityEditForm.hidden = false;
    els.activityModal.classList.toggle('is-edit-layout', true);
    els.activityModalTitle.textContent = 'Skapa ny aktivitet eller tema';
    els.btnDeleteActivity.hidden = true;
    els.btnOpenCopyActivity.hidden = true;
    if (els.btnOpenSaveTemplate) els.btnOpenSaveTemplate.hidden = false;

    // B3: Visa aktivitetsmallväljare enbart vid skapande av ny aktivitet
    if (els.createTemplateBar) {
      populateTemplateSelector();
      els.selectActivityTemplate.value = '';
      els.createTemplateBar.hidden = false;
    }

    els.chkIsMultiActivity.checked = false;

    populateActivityModalSelects(
      term,
      year,
      defaultRowId,
      defaultExecWeek,
      defaultExecWeek,
      ''
    );

    renderLabelPicker('tradition');
    updateModalHeaderLabelBadge('tradition');
    renderStatusPicker('planned');

    els.inputActTitle.value = '';
    els.inputActResponsible.value = '';
    els.inputActExactDate.value = '';
    els.inputActDescription.value = '';
    if (els.inputActLessons) {
      els.inputActLessons.value = '';
    }
    appState.draftChecklist = [];
    appState.draftAttachments = [];
    appState.draftSubActivities = [];
    els.inputNewCheckText.value = '';
    els.inputNewCheckAssignee.value = '';

    updateEditFormVisibilityForMode();

    els.activityModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => els.inputActTitle.focus(), 50);
  }

  function closeActivityModal() {
    closeFilePreviewModal();
    closeLibraryPickerModal();
    closeCopyActivityModal();
    closeSaveTemplateModal();
    closeManageTemplatesModal();
    els.activityModalBackdrop.hidden = true;
    els.activityModal?.classList.remove('is-edit-layout');
    if (els.btnModalOpenInPlan) els.btnModalOpenInPlan.hidden = true;
    if (els.modalPlanContextBadge) els.modalPlanContextBadge.hidden = true;
    appState.currentModalActivityId = null;
    appState.modalPlanId = null;
    syncBodyScrollLock();
  }

  // =========================================================================
  // STEG 2: Bifoga filer, Förhandsgranskning (Bild/PDF/Text) & Nedladdning
  // =========================================================================

  function getActiveDraftAttachments() {
    if (appState.isMultiActivityDraft) {
      const sub = appState.draftSubActivities[appState.activeSubIndex];
      if (!sub) return [];
      if (!Array.isArray(sub.attachments)) sub.attachments = [];
      return sub.attachments;
    }
    return appState.draftAttachments;
  }

  function renderModalAttachments() {
    const attachments = getActiveDraftAttachments();
    els.attachmentsCounter.textContent = `${attachments.length} ${
      attachments.length === 1 ? 'fil' : 'filer'
    }`;

    renderAttachmentCardsIntoContainer(
      els.editAttachmentsList,
      attachments,
      true
    );
  }

  function renderAttachmentCardsIntoContainer(containerEl, attachments, allowDelete) {
    containerEl.innerHTML = '';

    if (!Array.isArray(attachments) || attachments.length === 0) {
      if (allowDelete) {
        const emptyMsg = document.createElement('div');
        emptyMsg.className = 'attachments-empty-msg';
        emptyMsg.textContent =
          'Inga filer bifogade ännu. Dra och släpp en fil ovan eller klicka på "Välj fil från datorn".';
        containerEl.appendChild(emptyMsg);
      }
      return;
    }

    attachments.forEach((att, idx) => {
      const card = document.createElement('div');
      card.className = 'attachment-item-card';

      const cat = window.DataService.files.getFileCategory(att);
      const badgeLabel = window.DataService.files.getFileTypeBadgeLabel(att);
      const sizeStr = window.DataService.files.formatFileSize(att.size);
      const isPreviewable = window.DataService.files.isPreviewable(att);

      const badgeClass =
        cat === 'pdf'
          ? 'badge-type-pdf'
          : cat === 'image'
          ? 'badge-type-image'
          : cat === 'text'
          ? 'badge-type-text'
          : 'badge-type-other';

      const infoBtn = document.createElement('button');
      infoBtn.type = 'button';
      infoBtn.className = 'attachment-info-btn';
      infoBtn.title = isPreviewable
        ? `Klicka för att förhandsgranska "${att.name}"`
        : `Klicka för att ladda ner "${att.name}"`;
      infoBtn.innerHTML = `
        <span class="file-type-badge ${badgeClass}">${escapeHtml(badgeLabel)}</span>
        <span class="attachment-name-wrap">
          <span class="attachment-file-name">${escapeHtml(att.name)}</span>
          <span class="attachment-file-meta">${escapeHtml(sizeStr)}${
        isPreviewable ? ' • Klicka för att visa' : ' • Klicka för att ladda ner'
      }</span>
        </span>
      `;
      infoBtn.addEventListener('click', () => {
        if (isPreviewable) {
          openFilePreviewModal(att);
        } else {
          downloadAttachment(att);
        }
      });

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'attachment-actions';

      if (isPreviewable) {
        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.className = 'btn btn-secondary-blue btn-sm';
        previewBtn.title = `Förhandsgranska ${att.name}`;
        previewBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
          <span>Förhandsgranska</span>
        `;
        previewBtn.addEventListener('click', () => openFilePreviewModal(att));
        actionsDiv.appendChild(previewBtn);
      }

      const downloadBtn = document.createElement('button');
      downloadBtn.type = 'button';
      downloadBtn.className = 'btn btn-secondary-outline btn-sm';
      downloadBtn.title = `Ladda ner ${att.name} till datorn`;
      downloadBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        <span>Ladda ner</span>
      `;
      downloadBtn.addEventListener('click', () => downloadAttachment(att));
      actionsDiv.appendChild(downloadBtn);

      if (allowDelete && appState.isEditMode) {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'btn btn-danger-ghost btn-sm';
        removeBtn.title = `Ta bort filen ${att.name}`;
        removeBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
          <span>Ta bort</span>
        `;
        removeBtn.addEventListener('click', () => {
          if (
            window.confirm(
              `Är du säker på att du vill ta bort den bifogade filen "${att.name}"?`
            )
          ) {
            attachments.splice(idx, 1);
            persistAttachmentsImmediatelyIfExisting();
            renderModalAttachments();
            if (appState.isMultiActivityDraft) {
              renderEditSubactivityTabs();
            }
            showToast(`Filen "${att.name}" togs bort.`);
          }
        });
        actionsDiv.appendChild(removeBtn);
      }

      card.appendChild(infoBtn);
      card.appendChild(actionsDiv);
      containerEl.appendChild(card);
    });
  }

  async function handleFilesSelected(fileList) {
    if (!appState.isEditMode || !fileList || fileList.length === 0) return;

    try {
      const uploaded = await window.DataService.files.readFilesFromInput(fileList);
      if (uploaded.length === 0) return;

      const targetList = getActiveDraftAttachments();
      uploaded.forEach((att) => targetList.push(att));

      persistAttachmentsImmediatelyIfExisting();
      renderModalAttachments();
      if (appState.isMultiActivityDraft) {
        renderEditSubactivityTabs();
      }

      showToast(
        uploaded.length === 1
          ? `Filen "${uploaded[0].name}" har bifogats!`
          : `${uploaded.length} filer har bifogats!`
      );
    } catch (err) {
      console.error('Fel vid filuppladdning:', err);
      showToast('Kunde inte läsa in filen. Försök igen.');
    }
  }

  function persistAttachmentsImmediatelyIfExisting() {
    const planId = getModalPlanId();
    if (!planId || !appState.currentModalActivityId) return;
    const existing = window.DataService.activities.getActivityById(
      planId,
      appState.currentModalActivityId
    );
    if (!existing) return;

    existing.labelId = els.inputActLabel
      ? els.inputActLabel.value
      : appState.selectedLabelIdDraft || existing.labelId || 'ovrigt';
    existing.status = els.inputActStatus
      ? els.inputActStatus.value
      : appState.selectedStatusDraft || existing.status || 'planned';
    if (els.inputActLessons) {
      existing.lessonsLearned = els.inputActLessons.value.trim();
    }

    if (appState.isMultiActivityDraft) {
      syncCurrentSubactivityFromInputs();
      existing.subActivities = appState.draftSubActivities.map((s) => ({
        ...s,
        checklist: Array.isArray(s.checklist) ? s.checklist.map((c) => ({ ...c })) : [],
        attachments: Array.isArray(s.attachments) ? s.attachments.map((a) => ({ ...a })) : []
      }));
    } else {
      existing.attachments = appState.draftAttachments.map((a) => ({ ...a }));
    }

    window.DataService.activities.saveActivity(planId, existing);
    renderAuthenticatedApp();
  }

  async function downloadAttachment(att) {
    if (!att) return;
    const dataUrl = await window.DataService.files.resolveAttachmentDataUrl(att);
    if (!dataUrl) {
      showToast('Fildatan kunde inte hittas.');
      return;
    }

    const blob = window.DataService.files.dataUrlToBlob(dataUrl, att.mimeType);
    const downloadUrl = blob ? URL.createObjectURL(blob) : dataUrl;

    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = att.name || 'Bifogad_fil';
    document.body.appendChild(a);
    a.click();
    a.remove();

    if (blob) {
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);
    }
    showToast(`Laddar ner "${att.name}"...`);
  }

  async function openAttachmentInNewTab(att) {
    if (!att) return;
    const dataUrl = await window.DataService.files.resolveAttachmentDataUrl(att);
    if (!dataUrl) return;

    const blob = window.DataService.files.dataUrlToBlob(dataUrl, att.mimeType);
    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      window.open(objUrl, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(objUrl), 60000);
    } else {
      window.open(dataUrl, '_blank', 'noopener');
    }
  }

  async function openFilePreviewModal(att) {
    if (!att) return;
    const dataUrl = await window.DataService.files.resolveAttachmentDataUrl(att);
    if (!dataUrl) {
      showToast('Kunde inte öppna förhandsgranskning för filen.');
      return;
    }

    // Städa eventuell tidigare ObjectURL
    if (appState.currentPreviewObjectUrl) {
      URL.revokeObjectURL(appState.currentPreviewObjectUrl);
      appState.currentPreviewObjectUrl = null;
    }

    appState.currentPreviewAttachment = att;

    const cat = window.DataService.files.getFileCategory(att);
    const badgeLabel = window.DataService.files.getFileTypeBadgeLabel(att);
    const sizeStr = window.DataService.files.formatFileSize(att.size);

    els.previewFileTypeBadge.textContent = badgeLabel;
    els.previewFileTypeBadge.className = `file-type-badge ${
      cat === 'pdf'
        ? 'badge-type-pdf'
        : cat === 'image'
        ? 'badge-type-image'
        : 'badge-type-text'
    }`;
    els.previewFileTitle.textContent = att.name;
    els.previewFileMeta.textContent = `${sizeStr} • ${
      cat === 'pdf' ? 'PDF-dokument' : cat === 'image' ? 'Bild' : 'Textdokument'
    }`;

    els.previewStageContainer.innerHTML = '';

    if (cat === 'image') {
      const img = document.createElement('img');
      img.className = 'preview-image-el';
      img.src = dataUrl;
      img.alt = att.name;
      els.previewStageContainer.appendChild(img);
    } else if (cat === 'pdf') {
      const blob = window.DataService.files.dataUrlToBlob(dataUrl, 'application/pdf');
      const pdfUrl = blob ? URL.createObjectURL(blob) : dataUrl;
      if (blob) {
        appState.currentPreviewObjectUrl = pdfUrl;
      }
      const iframe = document.createElement('iframe');
      iframe.className = 'preview-pdf-frame';
      iframe.src = pdfUrl;
      iframe.title = `Förhandsgranskning av ${att.name}`;
      els.previewStageContainer.appendChild(iframe);
    } else if (cat === 'text') {
      const blob = window.DataService.files.dataUrlToBlob(dataUrl, 'text/plain');
      const textContent = blob ? await blob.text() : '';
      const pre = document.createElement('pre');
      pre.className = 'preview-text-box';
      pre.textContent = textContent || '(Tom textfil)';
      els.previewStageContainer.appendChild(pre);
    } else {
      downloadAttachment(att);
      return;
    }

    els.filePreviewModalBackdrop.hidden = false;
    syncBodyScrollLock();
  }

  function closeFilePreviewModal() {
    els.filePreviewModalBackdrop.hidden = true;
    els.previewStageContainer.innerHTML = '';
    appState.currentPreviewAttachment = null;
    if (appState.currentPreviewObjectUrl) {
      URL.revokeObjectURL(appState.currentPreviewObjectUrl);
      appState.currentPreviewObjectUrl = null;
    }
    syncBodyScrollLock();
  }

  function getActiveDraftChecklist() {
    if (appState.isMultiActivityDraft) {
      const sub = appState.draftSubActivities[appState.activeSubIndex];
      if (!sub) return [];
      if (!Array.isArray(sub.checklist)) sub.checklist = [];
      return sub.checklist;
    }
    return appState.draftChecklist;
  }

  function renderModalChecklist() {
    const items = getActiveDraftChecklist();
    const doneCount = items.filter((i) => i.completed).length;
    els.checklistCounter.textContent = `${doneCount}/${items.length} klara`;

    const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;
    if (els.checklistProgressBar) {
      els.checklistProgressBar.style.width = `${pct}%`;
    }

    els.checklistItemsContainer.innerHTML = '';

    if (items.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'checklist-empty-msg';
      emptyMsg.textContent =
        'Inga delmoment tillagda ännu. Lägg till en uppgift och ansvarig person nedan.';
      els.checklistItemsContainer.appendChild(emptyMsg);
      return;
    }

    items.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = `checklist-item-row ${item.completed ? 'is-completed' : ''}`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'check-checkbox';
      checkbox.checked = Boolean(item.completed);
      checkbox.title = 'Markera som klar / ej klar';
      checkbox.addEventListener('change', () => {
        items[index].completed = checkbox.checked;
        persistChecklistImmediatelyIfExisting();
        renderModalChecklist();
      });

      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.className = 'check-item-text-input';
      textInput.value = item.text;
      textInput.placeholder = 'Beskrivning av uppgiften...';
      textInput.addEventListener('input', () => {
        items[index].text = textInput.value;
        persistChecklistImmediatelyIfExisting();
      });

      const assigneeInput = document.createElement('input');
      assigneeInput.type = 'text';
      assigneeInput.className = 'check-item-assignee-input';
      assigneeInput.value = item.assignee || '';
      assigneeInput.placeholder = 'Ansvarig person...';
      assigneeInput.addEventListener('input', () => {
        items[index].assignee = assigneeInput.value;
        persistChecklistImmediatelyIfExisting();
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn-remove-check';
      removeBtn.title = 'Ta bort uppgift';
      removeBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      `;
      removeBtn.addEventListener('click', () => {
        items.splice(index, 1);
        persistChecklistImmediatelyIfExisting();
        renderModalChecklist();
      });

      row.appendChild(checkbox);
      row.appendChild(textInput);
      row.appendChild(assigneeInput);
      row.appendChild(removeBtn);
      els.checklistItemsContainer.appendChild(row);
    });
  }

  function handleAddChecklistItem() {
    const text = els.inputNewCheckText.value.trim();
    const assignee = els.inputNewCheckAssignee.value.trim();
    if (!text) {
      els.inputNewCheckText.focus();
      return;
    }

    const items = getActiveDraftChecklist();
    items.push({
      id: 'chk-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      text,
      assignee,
      completed: false
    });

    els.inputNewCheckText.value = '';
    els.inputNewCheckAssignee.value = '';
    persistChecklistImmediatelyIfExisting();
    renderModalChecklist();
    els.inputNewCheckText.focus();
  }

  function persistChecklistImmediatelyIfExisting() {
    const planId = getModalPlanId();
    if (!planId || !appState.currentModalActivityId) return;
    const existing = window.DataService.activities.getActivityById(
      planId,
      appState.currentModalActivityId
    );
    if (!existing) return;

    existing.labelId = els.inputActLabel
      ? els.inputActLabel.value
      : appState.selectedLabelIdDraft || existing.labelId || 'ovrigt';
    existing.status = els.inputActStatus
      ? els.inputActStatus.value
      : appState.selectedStatusDraft || existing.status || 'planned';
    if (els.inputActLessons) {
      existing.lessonsLearned = els.inputActLessons.value.trim();
    }

    if (appState.isMultiActivityDraft) {
      syncCurrentSubactivityFromInputs();
      existing.subActivities = appState.draftSubActivities.map((s) => ({
        ...s,
        checklist: Array.isArray(s.checklist) ? s.checklist.map((c) => ({ ...c })) : [],
        attachments: Array.isArray(s.attachments) ? s.attachments.map((a) => ({ ...a })) : []
      }));
    } else {
      existing.checklist = appState.draftChecklist.map((c) => ({ ...c }));
      existing.attachments = appState.draftAttachments.map((a) => ({ ...a }));
    }

    window.DataService.activities.saveActivity(planId, existing);
    renderAuthenticatedApp();
  }

  function handleSaveActivityForm(e) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const planId = getModalPlanId();
    if (!appState.isEditMode || !planId) return;

    if (
      document.activeElement === els.inputNewCheckText ||
      document.activeElement === els.inputNewCheckAssignee ||
      Date.now() - (appState.lastChecklistEnterAt || 0) < 400
    ) {
      if (els.inputNewCheckText && els.inputNewCheckText.value.trim()) {
        handleAddChecklistItem();
      }
      return;
    }

    const pendingCheckText = els.inputNewCheckText.value.trim();
    if (pendingCheckText) {
      const items = getActiveDraftChecklist();
      items.push({
        id: 'chk-' + Date.now(),
        text: pendingCheckText,
        assignee: els.inputNewCheckAssignee.value.trim(),
        completed: false
      });
      els.inputNewCheckText.value = '';
      els.inputNewCheckAssignee.value = '';
    }

    if (appState.isMultiActivityDraft) {
      syncCurrentSubactivityFromInputs();
    }

    const plan = getModalPlan();
    const execWeek = Number(els.selectActExecWeek.value);
    const endWeek = appState.isMultiActivityDraft
      ? Math.max(execWeek, Number(els.selectActEndWeek.value) || execWeek)
      : execWeek;

    const resolvedModalTerm =
      appState.currentModalTermDraft === 'vt'
        ? 'vt'
        : appState.currentModalTermDraft === 'ht'
        ? 'ht'
        : plan?.selectedTerm === 'vt'
        ? 'vt'
        : 'ht';

    const payload = {
      id: appState.currentModalActivityId,
      term: resolvedModalTerm,
      labelId: els.inputActLabel
        ? els.inputActLabel.value
        : appState.selectedLabelIdDraft || 'ovrigt',
      status: els.inputActStatus
        ? els.inputActStatus.value
        : appState.selectedStatusDraft || 'planned',
      lessonsLearned: els.inputActLessons ? els.inputActLessons.value.trim() : '',
      title: els.inputActTitle.value.trim(),
      rowId: els.selectActRow.value,
      isMultiActivity: appState.isMultiActivityDraft,
      executionWeek: execWeek,
      endWeek,
      exactDate: appState.isMultiActivityDraft ? '' : els.inputActExactDate.value,
      planningWeek: els.selectActPlanWeek.value ? Number(els.selectActPlanWeek.value) : null,
      responsible: els.inputActResponsible.value.trim(),
      description: els.inputActDescription.value.trim(),
      checklist: appState.isMultiActivityDraft
        ? []
        : appState.draftChecklist.filter((c) => String(c.text || '').trim().length > 0),
      attachments: appState.isMultiActivityDraft
        ? []
        : appState.draftAttachments.map((a) => ({ ...a })),
      subActivities: appState.isMultiActivityDraft
        ? appState.draftSubActivities.map((sub, idx) => ({
            ...sub,
            title: String(sub.title || '').trim() || `Delaktivitet ${idx + 1}`,
            checklist: Array.isArray(sub.checklist)
              ? sub.checklist.filter((c) => String(c.text || '').trim().length > 0)
              : [],
            attachments: Array.isArray(sub.attachments)
              ? sub.attachments.map((a) => ({ ...a }))
              : []
          }))
        : []
    };

    const isNew = !appState.currentModalActivityId;
    const saved = window.DataService.activities.saveActivity(planId, payload);
    if (saved && saved.isMultiActivity) {
      appState.expandedThemeIds.add(saved.id);
    }

    closeActivityModal();
    renderAuthenticatedApp();
    showToast(isNew ? 'Ny aktivitet skapad!' : 'Ändringarna har sparats.');
  }

  function handleDeleteActivity() {
    const planId = getModalPlanId();
    if (!appState.isEditMode || !planId || !appState.currentModalActivityId) {
      return;
    }
    const act = window.DataService.activities.getActivityById(
      planId,
      appState.currentModalActivityId
    );
    const title = act ? act.title : 'aktiviteten';
    const attCount = window.DataService.files.getTotalAttachmentCount(act);

    if (!window.confirm(`Är du säker på att du vill ta bort "${title}"?`)) {
      return;
    }

    let keepAttachmentsInPlan = false;
    if (attCount > 0) {
      keepAttachmentsInPlan = window.confirm(
        `Aktiviteten "${title}" har ${attCount} ${
          attCount === 1 ? 'bifogad fil' : 'bifogade filer'
        }.\n\nVill du behålla ${
          attCount === 1 ? 'filen som en allmän fil' : 'filerna som allmänna filer'
        } i planeringens mapp i Filbiblioteket?\n\n• Klicka OK för att spara kvar ${
          attCount === 1 ? 'filen' : 'filerna'
        } i planeringens mapp.\n• Klicka Avbryt för att radera ${
          attCount === 1 ? 'filen' : 'filerna'
        } permanent tillsammans med aktiviteten.`
      );
    }

    window.DataService.activities.deleteActivity(
      planId,
      appState.currentModalActivityId,
      { keepAttachmentsInPlan }
    );
    closeActivityModal();
    renderAuthenticatedApp();
    if (attCount > 0) {
      showToast(
        keepAttachmentsInPlan
          ? `Aktiviteten togs bort – ${attCount} ${
              attCount === 1 ? 'fil sparades' : 'filer sparades'
            } kvar i planeringens mapp.`
          : `Aktiviteten och dess ${attCount} ${
              attCount === 1 ? 'bifogade fil' : 'bifogade filer'
            } togs bort.`
      );
    } else {
      showToast('Aktiviteten togs bort.');
    }
  }

  // =========================================================================
  // MODAL 3: Lägg till / Redigera valfri kategorirad i aktuell planering
  // =========================================================================

  function openRowModal(rowId = null) {
    if (!appState.isEditMode || !appState.currentPlanId) return;
    appState.editingRowId = rowId;

    if (rowId) {
      const rows = window.DataService.plans.getRowsForPlan(appState.currentPlanId);
      const row = rows.find((r) => r.id === rowId);
      if (!row) return;
      els.rowModalTitle.textContent = 'Redigera kategorirad';
      els.inputRowName.value = row.name;
      els.inputRowSubtitle.value = row.subtitle || '';
      els.btnDeleteRow.hidden = row.isSystem;
    } else {
      els.rowModalTitle.textContent = 'Lägg till ny rad i översikten';
      els.inputRowName.value = '';
      els.inputRowSubtitle.value = '';
      els.btnDeleteRow.hidden = true;
    }

    els.rowModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => els.inputRowName.focus(), 50);
  }

  function closeRowModal() {
    els.rowModalBackdrop.hidden = true;
    appState.editingRowId = null;
    syncBodyScrollLock();
  }

  function handleRowFormSubmit(e) {
    e.preventDefault();
    if (!appState.isEditMode || !appState.currentPlanId) return;

    const name = els.inputRowName.value.trim();
    const subtitle = els.inputRowSubtitle.value.trim();
    if (!name) return;

    if (appState.editingRowId) {
      window.DataService.plans.updateRowInPlan(
        appState.currentPlanId,
        appState.editingRowId,
        { name, subtitle }
      );
      showToast('Raden har uppdaterats.');
    } else {
      window.DataService.plans.addRowToPlan(appState.currentPlanId, name, subtitle);
      showToast(`Raden "${name}" har lagts till.`);
    }

    closeRowModal();
    renderAuthenticatedApp();
  }

  function handleDeleteRow() {
    if (!appState.isEditMode || !appState.currentPlanId || !appState.editingRowId) return;
    if (
      window.confirm(
        'Vill du ta bort denna rad? Eventuella aktiviteter på raden flyttas till "Att genomföra".'
      )
    ) {
      window.DataService.plans.deleteRowFromPlan(
        appState.currentPlanId,
        appState.editingRowId
      );
      closeRowModal();
      renderAuthenticatedApp();
      showToast('Raden har tagits bort.');
    }
  }

  // =========================================================================
  // MODAL 4: Redigera skolans namn & beskrivning
  // =========================================================================

  function openSchoolModal() {
    if (!appState.isEditMode || !appState.currentSchoolId) return;
    const school = getActiveSchool();
    if (!school) return;

    els.inputSchoolName.value = school.name || '';
    els.inputSchoolDesc.value = school.description || '';
    els.schoolModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => els.inputSchoolName.focus(), 50);
  }

  function closeSchoolModal() {
    els.schoolModalBackdrop.hidden = true;
    syncBodyScrollLock();
  }

  function handleSchoolFormSubmit(e) {
    e.preventDefault();
    if (!appState.isEditMode || !appState.currentSchoolId) return;

    const name = els.inputSchoolName.value.trim();
    const description = els.inputSchoolDesc.value.trim();
    if (!name) return;

    window.DataService.schools.updateSchool(appState.currentSchoolId, {
      name,
      description
    });

    closeSchoolModal();
    renderLandingScreen();
    renderAuthenticatedApp();
    showToast('Skolans information har sparats.');
  }

  // =========================================================================
  // MODAL 9: Hämta befintliga filer från Filbiblioteket
  // =========================================================================

  function openLibraryPickerModal() {
    if (!appState.isEditMode || !appState.currentSchoolId) return;

    appState.pickerSelectedEntryMap = new Map();
    appState.pickerSearchQuery = '';
    appState.pickerYearFilter = 'all';

    if (els.inputPickerSearch) {
      els.inputPickerSearch.value = '';
    }
    if (els.btnPickerClearSearch) {
      els.btnPickerClearSearch.hidden = true;
    }

    const plans = window.DataService.plans.getPlansForSchool(appState.currentSchoolId);
    plans.forEach((p) => {
      if (p.academicYear) {
        ensureAcademicYearOptionExists(els.selectPickerYear, p.academicYear);
      }
    });
    if (els.selectPickerYear) {
      els.selectPickerYear.value = 'all';
    }

    renderLibraryPickerList();
    updateLibraryPickerFooter();

    els.libraryPickerModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => els.inputPickerSearch?.focus(), 50);
  }

  function closeLibraryPickerModal() {
    if (els.libraryPickerModalBackdrop) {
      els.libraryPickerModalBackdrop.hidden = true;
    }
    appState.pickerSelectedEntryMap.clear();
    syncBodyScrollLock();
  }

  function updateLibraryPickerFooter() {
    const count = appState.pickerSelectedEntryMap.size;
    if (els.pickerSelectedCount) {
      els.pickerSelectedCount.textContent = `${count} ${
        count === 1 ? 'fil vald' : 'filer valda'
      }`;
    }
    if (els.btnConfirmLibraryPicker) {
      els.btnConfirmLibraryPicker.disabled = count === 0;
    }
  }

  function getPickerEntryKey(entry) {
    return `${entry.attachment.id}::${entry.planId}::${entry.activityId || 'plan'}::${
      entry.subActivityId || ''
    }`;
  }

  function renderLibraryPickerList() {
    if (!els.libraryPickerList || !appState.currentSchoolId) return;

    const entries = window.DataService.files.getAllFilesForSchool(appState.currentSchoolId, {
      academicYear: appState.pickerYearFilter || 'all',
      searchQuery: appState.pickerSearchQuery || '',
      sortBy: 'date_desc'
    });

    els.libraryPickerList.innerHTML = '';

    if (entries.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'empty-state-box';
      emptyBox.style.padding = '1.8rem 1rem';
      emptyBox.innerHTML = `
        <h3 style="margin: 0 0 0.35rem 0;">Inga filer hittades</h3>
        <p style="margin: 0; font-size: 0.9rem;">
          ${
            appState.pickerSearchQuery || appState.pickerYearFilter !== 'all'
              ? 'Prova att ändra sökordet eller välj "Alla läsår".'
              : 'Det finns inga uppladdade filer i skolans Filbibliotek ännu.'
          }
        </p>
      `;
      els.libraryPickerList.appendChild(emptyBox);
      updateLibraryPickerFooter();
      return;
    }

    entries.forEach((entry) => {
      const att = entry.attachment;
      const key = getPickerEntryKey(entry);
      const isSelected = appState.pickerSelectedEntryMap.has(key);

      const cat = window.DataService.files.getFileCategory(att);
      const badgeLabel = window.DataService.files.getFileTypeBadgeLabel(att);
      const badgeClass =
        cat === 'pdf'
          ? 'badge-type-pdf'
          : cat === 'image'
          ? 'badge-type-image'
          : cat === 'text'
          ? 'badge-type-text'
          : 'badge-type-other';
      const sizeStr = window.DataService.files.formatFileSize(att.size);
      const sourceText =
        entry.sourceType === 'plan'
          ? 'Allmän fil i planeringen'
          : entry.sourceLabel || entry.activityTitle || 'Aktivitet';

      const row = document.createElement('label');
      row.className = `picker-file-row ${isSelected ? 'is-selected' : ''}`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'picker-file-checkbox';
      checkbox.checked = isSelected;
      checkbox.setAttribute('aria-label', `Välj filen ${att.name}`);

      const typeBadge = document.createElement('span');
      typeBadge.className = `file-type-badge ${badgeClass}`;
      typeBadge.textContent = badgeLabel;

      const infoDiv = document.createElement('div');
      infoDiv.className = 'picker-file-info';

      const nameEl = document.createElement('span');
      nameEl.className = 'picker-file-name';
      nameEl.textContent = att.name;

      const contextEl = document.createElement('span');
      contextEl.className = 'picker-file-context';
      contextEl.textContent = `${entry.planName} (${entry.academicYear}) • ${sourceText} • ${sizeStr}`;

      infoDiv.appendChild(nameEl);
      infoDiv.appendChild(contextEl);

      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          appState.pickerSelectedEntryMap.set(key, entry);
          row.classList.add('is-selected');
        } else {
          appState.pickerSelectedEntryMap.delete(key);
          row.classList.remove('is-selected');
        }
        updateLibraryPickerFooter();
      });

      row.appendChild(checkbox);
      row.appendChild(typeBadge);
      row.appendChild(infoDiv);
      els.libraryPickerList.appendChild(row);
    });

    updateLibraryPickerFooter();
  }

  async function handleConfirmLibraryPicker() {
    if (!appState.isEditMode || appState.pickerSelectedEntryMap.size === 0) return;

    const selectedEntries = Array.from(appState.pickerSelectedEntryMap.values());
    const btn = els.btnConfirmLibraryPicker;
    const prevText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Lägger till...';
    }

    try {
      const targetList = getActiveDraftAttachments();
      let addedCount = 0;

      for (let i = 0; i < selectedEntries.length; i++) {
        const entry = selectedEntries[i];
        const clonedAtt = await window.DataService.files.cloneAttachmentReferenceSafe(
          entry.attachment,
          i
        );
        targetList.push(clonedAtt);
        addedCount++;
      }

      persistAttachmentsImmediatelyIfExisting();
      renderModalAttachments();
      if (appState.isMultiActivityDraft) {
        renderEditSubactivityTabs();
      }

      closeLibraryPickerModal();
      showToast(
        addedCount === 1
          ? `Filen "${selectedEntries[0].attachment.name}" har hämtats från Filbiblioteket!`
          : `${addedCount} filer har hämtats från Filbiblioteket!`
      );
    } catch (err) {
      console.error('Kunde inte hämta filer från Filbiblioteket:', err);
      showToast('Kunde inte hämta valda filer. Försök igen.');
    } finally {
      if (btn) {
        btn.textContent = prevText || 'Lägg till valda filer';
      }
    }
  }

  // =========================================================================
  // MODAL 10: Kopiera aktivitet till annan planering (B1b med datumbekräftelse)
  // =========================================================================

  function buildCurrentEditActivitySnapshot(existingActivity = null) {
    if (appState.isMultiActivityDraft) {
      syncCurrentSubactivityFromInputs();
    }
    const plan = getModalPlan();
    const execWeek =
      Number(els.selectActExecWeek?.value) || existingActivity?.executionWeek || 36;
    const endWeek = appState.isMultiActivityDraft
      ? Math.max(execWeek, Number(els.selectActEndWeek?.value) || execWeek)
      : execWeek;

    return {
      ...(existingActivity || {}),
      term:
        existingActivity?.term === 'vt'
          ? 'vt'
          : existingActivity?.term === 'ht'
          ? 'ht'
          : appState.currentModalTermDraft === 'vt'
          ? 'vt'
          : 'ht',
      labelId: els.inputActLabel
        ? els.inputActLabel.value
        : appState.selectedLabelIdDraft || existingActivity?.labelId || 'ovrigt',
      status: els.inputActStatus
        ? els.inputActStatus.value
        : appState.selectedStatusDraft || existingActivity?.status || 'planned',
      lessonsLearned: els.inputActLessons
        ? els.inputActLessons.value.trim()
        : existingActivity?.lessonsLearned || '',
      title: els.inputActTitle?.value.trim() || existingActivity?.title || '',
      rowId: els.selectActRow?.value || existingActivity?.rowId || 'genomforande',
      isMultiActivity: appState.isMultiActivityDraft,
      executionWeek: execWeek,
      endWeek,
      exactDate: appState.isMultiActivityDraft ? '' : els.inputActExactDate?.value || '',
      planningWeek: els.selectActPlanWeek?.value
        ? Number(els.selectActPlanWeek.value)
        : null,
      responsible: els.inputActResponsible?.value.trim() || '',
      description: els.inputActDescription?.value.trim() || '',
      checklist: appState.isMultiActivityDraft
        ? []
        : appState.draftChecklist.filter((c) => String(c.text || '').trim().length > 0),
      attachments: appState.isMultiActivityDraft
        ? []
        : appState.draftAttachments.map((a) => ({ ...a })),
      subActivities: appState.isMultiActivityDraft
        ? appState.draftSubActivities.map((sub, idx) => ({
            ...sub,
            title: String(sub.title || '').trim() || `Delaktivitet ${idx + 1}`,
            checklist: Array.isArray(sub.checklist)
              ? sub.checklist.filter((c) => String(c.text || '').trim().length > 0)
              : [],
            attachments: Array.isArray(sub.attachments)
              ? sub.attachments.map((a) => ({ ...a }))
              : []
          }))
        : []
    };
  }

  function populateCopyWeekSelects(targetPlan, targetTerm, selectedExec, selectedEnd, selectedPlan) {
    const ctx = window.DuplicationHelper.getTargetTermContext(
      targetPlan.schoolId,
      targetPlan.academicYear,
      targetTerm
    );
    const weeks = ctx.weeks || [];

    els.selectCopyExecWeek.innerHTML = '';
    weeks.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = String(w.weekNumber);
      const brk = w.calendarMeta?.isBreakWeek ? ` (${w.calendarMeta.breakNames[0]})` : '';
      opt.textContent = `V. ${w.weekNumber} (${w.intervalText})${brk}`;
      if (w.weekNumber === Number(selectedExec)) opt.selected = true;
      els.selectCopyExecWeek.appendChild(opt);
    });

    const chosenStart = Number(els.selectCopyExecWeek.value) || weeks[0]?.weekNumber || 36;
    const chosenEnd = Math.max(chosenStart, Number(selectedEnd) || chosenStart);

    els.selectCopyEndWeek.innerHTML = '';
    weeks.forEach((w) => {
      if (w.weekNumber >= chosenStart) {
        const opt = document.createElement('option');
        opt.value = String(w.weekNumber);
        opt.textContent = `V. ${w.weekNumber} (${w.intervalText})`;
        if (w.weekNumber === chosenEnd) opt.selected = true;
        els.selectCopyEndWeek.appendChild(opt);
      }
    });

    els.selectCopyPlanWeek.innerHTML = '';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'Ingen planeringsvecka';
    els.selectCopyPlanWeek.appendChild(noneOpt);

    weeks.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = String(w.weekNumber);
      opt.textContent = `V. ${w.weekNumber} (${w.intervalText})`;
      if (selectedPlan && w.weekNumber === Number(selectedPlan)) opt.selected = true;
      els.selectCopyPlanWeek.appendChild(opt);
    });

    if (weeks.length > 0 && els.inputCopyExactDate) {
      els.inputCopyExactDate.min = weeks[0].mondayISO;
      els.inputCopyExactDate.max = weeks[weeks.length - 1].sundayISO;
    }

    return ctx;
  }

  function updateCopyThemeSubsNote() {
    const snap = appState.copyModalDraftSnapshot;
    if (!els.copyThemeSubsNote) return;
    if (!snap || !snap.isMultiActivity || !appState.copyModalSubActivities.length) {
      els.copyThemeSubsNote.hidden = true;
      els.copyThemeSubsNote.innerHTML = '';
      return;
    }
    const itemsHtml = appState.copyModalSubActivities
      .map((s) => {
        const dTxt = s.exactDate ? ` (${window.DateUtils.formatExactDateShort(s.exactDate)})` : '';
        return `<strong>${escapeHtml(s.title)}</strong>: V. ${s.week}${escapeHtml(dTxt)}`;
      })
      .join(' • ');
    els.copyThemeSubsNote.innerHTML = `Delaktiviteter i temat anpassas automatiskt: ${itemsHtml}`;
    els.copyThemeSubsNote.hidden = false;
  }

  function updateCopyCalendarWarning() {
    const targetPlanId = els.selectCopyTargetPlan?.value;
    const snap = appState.copyModalDraftSnapshot;
    if (!targetPlanId || !snap || !window.DuplicationHelper) {
      renderConflictWarningBox(els.copyCalendarWarning, []);
      return;
    }
    const targetPlan = window.DataService.plans.getPlanById(targetPlanId);
    if (!targetPlan) {
      renderConflictWarningBox(els.copyCalendarWarning, []);
      return;
    }

    const targetTerm = els.selectCopyTargetTerm.value || 'ht';
    const execWeek = Number(els.selectCopyExecWeek.value);
    const endWeek = snap.isMultiActivity
      ? Math.max(execWeek, Number(els.selectCopyEndWeek.value) || execWeek)
      : execWeek;
    const exactDate = snap.isMultiActivity ? '' : els.inputCopyExactDate.value || '';

    const warnings = window.DuplicationHelper.checkProposalConflicts({
      schoolId: targetPlan.schoolId,
      targetAcademicYear: targetPlan.academicYear,
      term: targetTerm,
      isMultiActivity: snap.isMultiActivity,
      executionWeek: execWeek,
      endWeek,
      exactDate
    });

    if (snap.isMultiActivity && appState.copyModalSubActivities.length > 0) {
      const seen = new Set(warnings.map((w) => w.message));
      appState.copyModalSubActivities.forEach((sub) => {
        const subWarns = window.DuplicationHelper.checkProposalConflicts({
          schoolId: targetPlan.schoolId,
          targetAcademicYear: targetPlan.academicYear,
          term: targetTerm,
          isMultiActivity: false,
          executionWeek: sub.week,
          endWeek: sub.week,
          exactDate: sub.exactDate || ''
        });
        subWarns.forEach((w) => {
          const labelled = `${sub.title}: ${w.message}`;
          if (!seen.has(labelled) && !seen.has(w.message)) {
            seen.add(labelled);
            warnings.push({ ...w, message: labelled });
          }
        });
      });
    }

    renderConflictWarningBox(els.copyCalendarWarning, warnings);
  }

  function populateCopyPlacementForSelectedTarget() {
    const targetPlanId = els.selectCopyTargetPlan.value;
    const snap = appState.copyModalDraftSnapshot;
    const sourcePlan = getModalPlan();

    if (!targetPlanId || !snap || !sourcePlan) {
      if (els.copyPlacementSection) els.copyPlacementSection.hidden = true;
      return;
    }

    const targetPlan = window.DataService.plans.getPlanById(targetPlanId);
    if (!targetPlan) {
      if (els.copyPlacementSection) els.copyPlacementSection.hidden = true;
      return;
    }

    const isDifferentYear = targetPlan.academicYear !== sourcePlan.academicYear;
    const targetTerm = snap.term || 'ht';
    els.selectCopyTargetTerm.value = targetTerm;

    const ctx = window.DuplicationHelper.getTargetTermContext(
      targetPlan.schoolId,
      targetPlan.academicYear,
      targetTerm
    );
    const weeks = ctx.weeks || [];

    const clampedExec = window.DuplicationHelper.clampWeekToTargetWeeks(
      snap.executionWeek,
      weeks
    );
    const clampedEnd = snap.isMultiActivity
      ? window.DuplicationHelper.clampWeekToTargetWeeks(snap.endWeek || snap.executionWeek, weeks)
      : clampedExec;
    const clampedPlan = snap.planningWeek
      ? window.DuplicationHelper.clampWeekToTargetWeeks(snap.planningWeek, weeks)
      : null;

    let proposedExec = clampedExec.weekNumber;
    let proposedEnd = Math.max(proposedExec, clampedEnd.weekNumber);
    let proposedPlan = clampedPlan ? clampedPlan.weekNumber : '';
    let proposedExactDate = '';
    let shiftedDateFlag = false;

    if (!snap.isMultiActivity && snap.exactDate) {
      if (isDifferentYear) {
        const shifted = window.DuplicationHelper.shiftDateToTargetYear(
          snap.exactDate,
          targetTerm,
          targetPlan.academicYear,
          weeks
        );
        proposedExactDate = shifted.date;
        if (shifted.weekNumber) proposedExec = shifted.weekNumber;
        shiftedDateFlag = shifted.wasShifted;
      } else {
        proposedExactDate = snap.exactDate;
      }
    }

    // Skift även delaktiviteters veckor/datum om det är ett tema
    appState.copyModalSubActivities = (snap.subActivities || []).map((sub) => {
      const cSub = window.DuplicationHelper.clampWeekToTargetWeeks(
        sub.week || snap.executionWeek,
        weeks
      );
      let sWeek = Math.min(proposedEnd, Math.max(proposedExec, cSub.weekNumber));
      let sDate = '';
      if (sub.exactDate) {
        if (isDifferentYear) {
          const sShift = window.DuplicationHelper.shiftDateToTargetYear(
            sub.exactDate,
            targetTerm,
            targetPlan.academicYear,
            weeks
          );
          sDate = sShift.date;
          if (sShift.weekNumber) {
            sWeek = Math.min(proposedEnd, Math.max(proposedExec, sShift.weekNumber));
          }
          if (sShift.wasShifted) shiftedDateFlag = true;
        } else {
          sDate = sub.exactDate;
        }
      }
      return { ...sub, week: sWeek, exactDate: sDate };
    });

    if (els.labelCopyExecWeek) {
      els.labelCopyExecWeek.textContent = snap.isMultiActivity
        ? 'Startvecka (tema) *'
        : 'Genomförandevecka *';
    }
    els.groupCopyEndWeek.hidden = !snap.isMultiActivity;
    els.groupCopyExactDate.hidden = snap.isMultiActivity;

    populateCopyWeekSelects(targetPlan, targetTerm, proposedExec, proposedEnd, proposedPlan);
    els.inputCopyExactDate.value = proposedExactDate;

    if (els.copyYearShiftPill) {
      if (isDifferentYear && shiftedDateFlag) {
        els.copyYearShiftPill.textContent = `Datum flyttat till ${targetPlan.academicYear}`;
        els.copyYearShiftPill.hidden = false;
      } else if (isDifferentYear) {
        els.copyYearShiftPill.textContent = `Mål-läsår ${targetPlan.academicYear}`;
        els.copyYearShiftPill.hidden = false;
      } else {
        els.copyYearShiftPill.hidden = true;
      }
    }

    updateCopyThemeSubsNote();
    updateCopyCalendarWarning();
    els.copyPlacementSection.hidden = false;
  }

  function handleCopyTargetTermChange() {
    const targetPlan = window.DataService.plans.getPlanById(els.selectCopyTargetPlan.value);
    const snap = appState.copyModalDraftSnapshot;
    if (!targetPlan || !snap) return;

    const newTerm = els.selectCopyTargetTerm.value;
    const ctx = window.DuplicationHelper.getTargetTermContext(
      targetPlan.schoolId,
      targetPlan.academicYear,
      newTerm
    );
    const weeks = ctx.weeks || [];
    const defaultWeek =
      weeks[Math.min(4, Math.max(0, weeks.length - 1))]?.weekNumber || 36;
    const spanLen = snap.isMultiActivity
      ? Math.max(0, (snap.endWeek || snap.executionWeek) - snap.executionWeek)
      : 0;
    const newStart = newTerm === snap.term
      ? window.DuplicationHelper.clampWeekToTargetWeeks(snap.executionWeek, weeks).weekNumber
      : defaultWeek;
    const newEnd = window.DuplicationHelper.clampWeekToTargetWeeks(
      newStart + spanLen,
      weeks
    ).weekNumber;

    populateCopyWeekSelects(targetPlan, newTerm, newStart, newEnd, '');
    els.inputCopyExactDate.value = '';

    if (snap.isMultiActivity) {
      appState.copyModalSubActivities = (snap.subActivities || []).map((sub) => {
        const offset = Math.max(0, (Number(sub.week) || snap.executionWeek) - snap.executionWeek);
        const clamped = window.DuplicationHelper.clampWeekToTargetWeeks(
          newStart + offset,
          weeks
        ).weekNumber;
        return {
          ...sub,
          week: Math.min(newEnd, Math.max(newStart, clamped)),
          exactDate: ''
        };
      });
      updateCopyThemeSubsNote();
    }

    updateCopyCalendarWarning();
  }

  function handleCopyExecWeekChange() {
    const targetPlan = window.DataService.plans.getPlanById(els.selectCopyTargetPlan.value);
    const snap = appState.copyModalDraftSnapshot;
    if (!targetPlan || !snap) return;

    const targetTerm = els.selectCopyTargetTerm.value;
    const newStart = Number(els.selectCopyExecWeek.value);
    const currentEnd = Number(els.selectCopyEndWeek.value) || newStart;
    const ctx = window.DuplicationHelper.getTargetTermContext(
      targetPlan.schoolId,
      targetPlan.academicYear,
      targetTerm
    );
    const weeks = ctx.weeks || [];

    if (snap.isMultiActivity) {
      const targetEnd = Math.max(newStart, currentEnd);
      els.selectCopyEndWeek.innerHTML = '';
      weeks.forEach((w) => {
        if (w.weekNumber >= newStart) {
          const opt = document.createElement('option');
          opt.value = String(w.weekNumber);
          opt.textContent = `V. ${w.weekNumber} (${w.intervalText})`;
          if (w.weekNumber === targetEnd) opt.selected = true;
          els.selectCopyEndWeek.appendChild(opt);
        }
      });
      appState.copyModalSubActivities.forEach((sub) => {
        if (sub.week < newStart) sub.week = newStart;
        if (sub.week > targetEnd) sub.week = targetEnd;
      });
      updateCopyThemeSubsNote();
    } else if (els.inputCopyExactDate.value) {
      const targetWObj = weeks.find((w) => w.weekNumber === newStart);
      const moved = shiftIsoDateToWeekSameWeekday(els.inputCopyExactDate.value, targetWObj);
      els.inputCopyExactDate.value = moved || '';
    }

    updateCopyCalendarWarning();
  }

  function handleCopyEndWeekChange() {
    const snap = appState.copyModalDraftSnapshot;
    if (!snap || !snap.isMultiActivity) return;
    const startW = Number(els.selectCopyExecWeek.value);
    const endW = Math.max(startW, Number(els.selectCopyEndWeek.value) || startW);
    appState.copyModalSubActivities.forEach((sub) => {
      if (sub.week < startW) sub.week = startW;
      if (sub.week > endW) sub.week = endW;
    });
    updateCopyThemeSubsNote();
    updateCopyCalendarWarning();
  }

  function handleCopyExactDateChange() {
    const val = els.inputCopyExactDate.value;
    if (val) {
      const info = window.DateUtils.getWeekInfoFromISODate(val);
      if (info) {
        const hasOption = Array.from(els.selectCopyExecWeek.options).some(
          (o) => Number(o.value) === info.weekNumber
        );
        if (hasOption) {
          els.selectCopyExecWeek.value = String(info.weekNumber);
        }
      }
    }
    updateCopyCalendarWarning();
  }

  function openCopyActivityModal() {
    const modalPlanId = getModalPlanId();
    if (
      !appState.isEditMode ||
      !appState.currentSchoolId ||
      !modalPlanId ||
      !appState.currentModalActivityId
    ) {
      return;
    }

    const existing = window.DataService.activities.getActivityById(
      modalPlanId,
      appState.currentModalActivityId
    );
    if (!existing) return;

    const draftSnapshot = buildCurrentEditActivitySnapshot(existing);
    appState.copyModalDraftSnapshot = draftSnapshot;
    appState.copyModalSubActivities = [];

    if (els.copyActivityNameDisplay) {
      els.copyActivityNameDisplay.textContent = `"${draftSnapshot.title || existing.title}"`;
    }
    if (els.chkCopyResetChecklist) els.chkCopyResetChecklist.checked = true;
    if (els.chkCopyIncludeAttachments) els.chkCopyIncludeAttachments.checked = true;

    const otherPlans = window.DataService.plans
      .getPlansForSchool(appState.currentSchoolId, {
        academicYear: 'all',
        sortBy: 'created_desc'
      })
      .filter((p) => p.id !== modalPlanId);

    els.selectCopyTargetPlan.innerHTML = '';

    if (otherPlans.length === 0) {
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = 'Inga andra planeringar finns på denna skola';
      els.selectCopyTargetPlan.appendChild(emptyOpt);
      els.selectCopyTargetPlan.disabled = true;
      els.btnConfirmCopyActivity.disabled = true;
      els.copyPlacementSection.hidden = true;
      els.copyActivityError.textContent =
        'Skolan har bara en planering just nu. Skapa först en ny läsårsplanering i översikten för att kunna kopiera hit.';
      els.copyActivityError.hidden = false;
    } else {
      otherPlans.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `Läsår ${p.academicYear} – ${p.name}`;
        els.selectCopyTargetPlan.appendChild(opt);
      });
      els.selectCopyTargetPlan.disabled = false;
      els.btnConfirmCopyActivity.disabled = false;
      els.copyActivityError.hidden = true;
      populateCopyPlacementForSelectedTarget();
    }

    els.copyActivityModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => {
      if (!els.selectCopyTargetPlan.disabled) {
        els.selectCopyTargetPlan.focus();
      }
    }, 50);
  }

  function closeCopyActivityModal() {
    if (els.copyActivityModalBackdrop) {
      els.copyActivityModalBackdrop.hidden = true;
    }
    if (els.copyActivityError) {
      els.copyActivityError.hidden = true;
    }
    appState.copyModalDraftSnapshot = null;
    appState.copyModalSubActivities = [];
    syncBodyScrollLock();
  }

  async function handleCopyActivitySubmit(e) {
    e.preventDefault();
    const modalPlanId = getModalPlanId();
    if (!appState.isEditMode || !modalPlanId || !appState.currentModalActivityId) {
      return;
    }

    const targetPlanId = els.selectCopyTargetPlan.value;
    if (!targetPlanId) {
      els.copyActivityError.textContent = 'Välj vilken planering aktiviteten ska kopieras till.';
      els.copyActivityError.hidden = false;
      return;
    }

    const existing = window.DataService.activities.getActivityById(
      modalPlanId,
      appState.currentModalActivityId
    );
    const draftSnapshot =
      appState.copyModalDraftSnapshot || buildCurrentEditActivitySnapshot(existing);
    if (!draftSnapshot) {
      els.copyActivityError.textContent = 'Kunde inte hitta aktiviteten som ska kopieras.';
      els.copyActivityError.hidden = false;
      return;
    }

    const targetTerm = els.selectCopyTargetTerm.value || draftSnapshot.term || 'ht';
    const execWeek = Number(els.selectCopyExecWeek.value) || draftSnapshot.executionWeek;
    const endWeek = draftSnapshot.isMultiActivity
      ? Math.max(execWeek, Number(els.selectCopyEndWeek.value) || execWeek)
      : execWeek;
    const planWeek = els.selectCopyPlanWeek.value
      ? Number(els.selectCopyPlanWeek.value)
      : null;
    const exactDate = draftSnapshot.isMultiActivity ? '' : els.inputCopyExactDate.value || '';
    const resetChecklists = Boolean(els.chkCopyResetChecklist?.checked);
    const includeAttachments = Boolean(els.chkCopyIncludeAttachments?.checked);

    const btn = els.btnConfirmCopyActivity;
    const prevBtnText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Kopierar...';
    }

    try {
      const result = await window.DataService.activities.copyActivityToPlan(
        modalPlanId,
        draftSnapshot,
        targetPlanId,
        {
          targetTerm,
          executionWeek: execWeek,
          endWeek,
          planningWeek: planWeek,
          exactDate,
          resetChecklists,
          includeAttachments,
          subActivitiesOverride: draftSnapshot.isMultiActivity
            ? appState.copyModalSubActivities
            : null
        }
      );

      if (!result.ok) {
        els.copyActivityError.textContent =
          result.error || 'Kunde inte kopiera aktiviteten.';
        els.copyActivityError.hidden = false;
        return;
      }

      closeCopyActivityModal();
      renderAuthenticatedApp();
      showToast(
        `Aktiviteten "${draftSnapshot.title}" har kopierats till "${result.targetPlanName}" (${result.targetAcademicYear}, V. ${execWeek})!`
      );
    } catch (err) {
      console.error('Fel vid kopiering av aktivitet:', err);
      els.copyActivityError.textContent = 'Ett oväntat fel uppstod vid kopieringen.';
      els.copyActivityError.hidden = false;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prevBtnText || 'Bekräfta & kopiera aktivitet';
      }
    }
  }

  // =========================================================================
  // B3: AVSKALADE AKTIVITETSMALLAR (Val vid skapande + Modal 12 + Modal 13)
  // =========================================================================

  function populateTemplateSelector() {
    if (!els.selectActivityTemplate || !appState.currentSchoolId || !window.DataService.templates) {
      return;
    }
    const prevValue = els.selectActivityTemplate.value;
    const templates = window.DataService.templates.getTemplatesForSchool(
      appState.currentSchoolId
    );

    els.selectActivityTemplate.innerHTML = '';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = 'Tom aktivitet (standard)';
    els.selectActivityTemplate.appendChild(emptyOpt);

    templates.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      const checkCount = tpl.isMultiActivity
        ? (tpl.subActivities || []).reduce(
            (sum, s) => sum + (Array.isArray(s.checklist) ? s.checklist.length : 0),
            0
          )
        : (tpl.checklist || []).length;
      const metaPart = tpl.isMultiActivity
        ? `Tema • ${(tpl.subActivities || []).length} delaktiviteter`
        : checkCount > 0
        ? `${checkCount} checklistpunkter`
        : 'Mall';
      opt.textContent = `${tpl.name} (${metaPart})`;
      if (tpl.id === prevValue) opt.selected = true;
      els.selectActivityTemplate.appendChild(opt);
    });
  }

  async function handleActivityTemplateSelectChange() {
    const templateId = els.selectActivityTemplate.value;
    const plan = getModalPlan();
    if (!plan) return;

    const term =
      appState.currentModalTermDraft === 'vt'
        ? 'vt'
        : plan.selectedTerm === 'vt'
        ? 'vt'
        : 'ht';
    const year = getCalendarYearForPlan(plan, term);
    const { weeks } = getTermWeekDataForPlan(plan, term);
    const currentRowId = els.selectActRow.value || 'genomforande';
    const currentExecWeek =
      Number(els.selectActExecWeek.value) || weeks[0]?.weekNumber || 36;

    if (!templateId) {
      // Återgå till tom aktivitet (behåll vald rad & genomförandevecka)
      appState.isMultiActivityDraft = false;
      appState.activeSubIndex = 0;
      els.chkIsMultiActivity.checked = false;
      els.inputActTitle.value = '';
      els.inputActResponsible.value = '';
      els.inputActExactDate.value = '';
      els.inputActDescription.value = '';
      if (els.inputActLessons) els.inputActLessons.value = '';
      renderLabelPicker('tradition');
      updateModalHeaderLabelBadge('tradition');
      renderStatusPicker('planned');
      populateActivityModalSelects(term, year, currentRowId, currentExecWeek, currentExecWeek, '');
      appState.draftChecklist = [];
      appState.draftAttachments = [];
      appState.draftSubActivities = [];
      updateEditFormVisibilityForMode();
      return;
    }

    const draft = await window.DataService.templates.materializeTemplateToDraft(templateId, {
      baseExecutionWeek: currentExecWeek,
      termWeeks: weeks
    });
    if (!draft) return;

    appState.isMultiActivityDraft = Boolean(draft.isMultiActivity);
    appState.activeSubIndex = 0;
    els.chkIsMultiActivity.checked = Boolean(draft.isMultiActivity);

    renderLabelPicker(draft.labelId);
    updateModalHeaderLabelBadge(draft.labelId);
    renderStatusPicker('planned');

    populateActivityModalSelects(
      term,
      year,
      currentRowId,
      draft.executionWeek,
      draft.endWeek || draft.executionWeek,
      draft.planningWeek || ''
    );

    els.inputActTitle.value = draft.title || '';
    els.inputActResponsible.value = draft.responsible || '';
    els.inputActExactDate.value = '';
    els.inputActDescription.value = draft.description || '';
    if (els.inputActLessons) {
      els.inputActLessons.value = draft.lessonsLearned || '';
    }

    appState.draftChecklist = Array.isArray(draft.checklist) ? draft.checklist : [];
    appState.draftAttachments = Array.isArray(draft.attachments) ? draft.attachments : [];
    appState.draftSubActivities = Array.isArray(draft.subActivities) ? draft.subActivities : [];

    updateEditFormVisibilityForMode();

    const planMsg = draft.planningWeek
      ? ` Planeringsstart föreslagen till V. ${draft.planningWeek}.`
      : '';
    showToast(`Mallen "${draft.title}" har fyllts i.${planMsg}`);
  }

  // --- Modal 12: Spara aktivitet som mall ---

  function openSaveTemplateModal() {
    if (!appState.isEditMode || !appState.currentSchoolId) return;

    const snap = buildCurrentEditActivitySnapshot();
    const totalAtts = snap.isMultiActivity
      ? (snap.subActivities || []).reduce(
          (sum, s) => sum + (Array.isArray(s.attachments) ? s.attachments.length : 0),
          0
        )
      : (snap.attachments || []).length;

    els.inputTemplateName.value = snap.title || '';
    els.saveTemplateError.hidden = true;

    if (totalAtts > 0) {
      els.saveTemplateAttachWrap.hidden = false;
      els.chkTemplateIncludeAttachments.checked = true;
      els.saveTemplateAttachCount.textContent = `(${totalAtts} ${
        totalAtts === 1 ? 'fil' : 'filer'
      })`;
    } else {
      els.saveTemplateAttachWrap.hidden = true;
      els.chkTemplateIncludeAttachments.checked = false;
      els.saveTemplateAttachCount.textContent = '';
    }

    els.saveTemplateModalBackdrop.hidden = false;
    syncBodyScrollLock();
    setTimeout(() => {
      els.inputTemplateName.focus();
      els.inputTemplateName.select();
    }, 50);
  }

  function closeSaveTemplateModal() {
    if (els.saveTemplateModalBackdrop) {
      els.saveTemplateModalBackdrop.hidden = true;
    }
    if (els.saveTemplateError) {
      els.saveTemplateError.hidden = true;
    }
    syncBodyScrollLock();
  }

  async function handleSaveTemplateSubmit(e) {
    e.preventDefault();
    if (!appState.isEditMode || !appState.currentSchoolId) return;

    const name = els.inputTemplateName.value.trim();
    if (!name) {
      els.saveTemplateError.textContent = 'Ange ett namn på aktivitetsmallen.';
      els.saveTemplateError.hidden = false;
      els.inputTemplateName.focus();
      return;
    }

    const snap = buildCurrentEditActivitySnapshot();
    const includeAttachments = Boolean(
      !els.saveTemplateAttachWrap.hidden && els.chkTemplateIncludeAttachments.checked
    );

    const btn = els.btnConfirmSaveTemplate;
    const prevText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Sparar...';
    }

    try {
      const res = await window.DataService.templates.createTemplateFromActivity(
        appState.currentSchoolId,
        {
          name,
          activityData: snap,
          includeAttachments
        }
      );

      if (!res.ok) {
        els.saveTemplateError.textContent = res.error || 'Kunde inte spara mallen.';
        els.saveTemplateError.hidden = false;
        return;
      }

      closeSaveTemplateModal();
      populateTemplateSelector();
      showToast(`Aktivitetsmallen "${res.template.name}" har sparats på skolan!`);
    } catch (err) {
      console.error('Fel vid sparande av aktivitetsmall:', err);
      els.saveTemplateError.textContent = 'Ett oväntat fel uppstod vid sparandet.';
      els.saveTemplateError.hidden = false;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prevText || 'Spara mall';
      }
    }
  }

  // --- Modal 13: Hantera skolans aktivitetsmallar ---

  function openManageTemplatesModal() {
    if (!appState.currentSchoolId) return;
    renderManageTemplatesList();
    els.manageTemplatesModalBackdrop.hidden = false;
    syncBodyScrollLock();
  }

  function closeManageTemplatesModal() {
    if (els.manageTemplatesModalBackdrop) {
      els.manageTemplatesModalBackdrop.hidden = true;
    }
    syncBodyScrollLock();
  }

  function renderManageTemplatesList() {
    if (!els.manageTemplatesList || !appState.currentSchoolId || !window.DataService.templates) {
      return;
    }

    const templates = window.DataService.templates.getTemplatesForSchool(
      appState.currentSchoolId
    );
    els.manageTemplatesList.innerHTML = '';

    if (templates.length === 0) {
      els.manageTemplatesList.innerHTML =
        '<div class="checklist-empty-msg">Det finns inga sparade aktivitetsmallar ännu. Öppna valfri aktivitet i redigeringsläge och klicka på "Spara som mall" för att skapa en.</div>';
      return;
    }

    templates.forEach((tpl) => {
      const labelMeta = getLabelMeta(tpl.labelId);
      const checkCount = tpl.isMultiActivity
        ? (tpl.subActivities || []).reduce(
            (sum, s) => sum + (Array.isArray(s.checklist) ? s.checklist.length : 0),
            0
          )
        : (tpl.checklist || []).length;
      const fileCount = tpl.isMultiActivity
        ? (tpl.subActivities || []).reduce(
            (sum, s) => sum + (Array.isArray(s.attachments) ? s.attachments.length : 0),
            0
          )
        : (tpl.attachments || []).length;

      const metaParts = [];
      if (tpl.isMultiActivity) {
        metaParts.push(`Tema (${(tpl.subActivities || []).length} delaktiviteter)`);
      }
      if (checkCount > 0) {
        metaParts.push(`${checkCount} checklistpunkter`);
      }
      if (fileCount > 0) {
        metaParts.push(`${fileCount} ${fileCount === 1 ? 'fil' : 'filer'}`);
      }
      if (tpl.recommendedPlanningOffsetWeeks > 0) {
        metaParts.push(`Planeringsstart ~${tpl.recommendedPlanningOffsetWeeks} v. före`);
      }

      const row = document.createElement('div');
      row.className = `manage-template-row label-theme-${labelMeta.id}`;
      row.innerHTML = `
        <div class="manage-template-info">
          <div class="manage-template-name-line">
            <span class="manage-template-name">${escapeHtml(tpl.name)}</span>
            <span class="activity-label-pill label-theme-${labelMeta.id}">${escapeHtml(
        labelMeta.name
      )}</span>
          </div>
          <span class="manage-template-meta">${escapeHtml(
        metaParts.join(' • ') || 'Grundmall'
      )}</span>
        </div>
        ${
          appState.isEditMode
            ? `<button type="button" class="btn btn-danger-ghost btn-sm" data-delete-tpl="${escapeHtml(
                tpl.id
              )}">Ta bort</button>`
            : ''
        }
      `;

      const delBtn = row.querySelector('[data-delete-tpl]');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          if (
            window.confirm(
              `Vill du ta bort mallen "${tpl.name}"?\n\nBefintliga aktiviteter i planeringarna påverkas inte.`
            )
          ) {
            window.DataService.templates.deleteTemplate(tpl.id);
            renderManageTemplatesList();
            populateTemplateSelector();
            showToast(`Mallen "${tpl.name}" har tagits bort.`);
          }
        });
      }

      els.manageTemplatesList.appendChild(row);
    });
  }

  // =========================================================================
  // STEG 3: Dedikerad A4-utskrift / "Spara PDF" (Aktivitet, Tema & Termin)
  // =========================================================================

  let printFallbackTimer = null;

  function formatPrintAttachmentsListHtml(attachments, headingText = 'Bifogade filer & dokument') {
    if (!Array.isArray(attachments) || attachments.length === 0) return '';
    const itemsHtml = attachments
      .map((att) => {
        const badge = window.DataService.files.getFileTypeBadgeLabel(att);
        const sizeStr = window.DataService.files.formatFileSize(att.size);
        return `<li><strong>${escapeHtml(att.name)}</strong> <span style="color:#475569;">(${escapeHtml(
          badge
        )}, ${escapeHtml(sizeStr)})</span></li>`;
      })
      .join('');

    return `
      <div class="print-section-box" style="margin-top: 0.55rem; margin-bottom: 0;">
        <h4 class="print-section-heading">${escapeHtml(headingText)} (${attachments.length})</h4>
        <ul class="print-attachments-list">${itemsHtml}</ul>
      </div>
    `;
  }

  function sortSubActivitiesChronologically(subActivities = []) {
    return subActivities
      .map((sub, originalIndex) => ({ sub, originalIndex }))
      .sort((a, b) => {
        const wA = Number(a.sub.week) || 0;
        const wB = Number(b.sub.week) || 0;
        if (wA !== wB) return wA - wB;
        const dA = String(a.sub.exactDate || '');
        const dB = String(b.sub.exactDate || '');
        if (dA && dB && dA !== dB) return dA.localeCompare(dB);
        return a.originalIndex - b.originalIndex;
      });
  }

  function buildActivityPrintHtml(school, plan, activity) {
    const term = activity.term || plan.selectedTerm || 'ht';
    const year = getCalendarYearForPlan(plan, term);
    const termName = term === 'ht' ? `Hösttermin ${year}` : `Vårtermin ${year}`;
    const { weeks } = getTermWeekDataForPlan(plan, term);
    const weekMap = new Map();
    weeks.forEach((w) => weekMap.set(w.weekNumber, w));

    const rows = window.DataService.plans.getRowsForPlan(plan.id);
    const rowObj = rows.find((r) => r.id === activity.rowId);
    const rowName = rowObj ? rowObj.name : 'Att genomföra';
    const labelMeta = getLabelMeta(activity.labelId);
    const statusMeta = getStatusMeta(activity.status || 'planned');

    const execWeekObj = weekMap.get(activity.executionWeek);
    const endWeekObj = activity.endWeek ? weekMap.get(activity.endWeek) : execWeekObj;
    const planWeekObj = activity.planningWeek ? weekMap.get(activity.planningWeek) : null;

    let execValueStr = execWeekObj
      ? `V. ${activity.executionWeek} (${execWeekObj.intervalText})`
      : `V. ${activity.executionWeek}`;
    if (activity.isMultiActivity) {
      const endW = activity.endWeek || activity.executionWeek;
      if (endW > activity.executionWeek) {
        const sText = execWeekObj ? execWeekObj.intervalText.split('–')[0] : '';
        const eText = endWeekObj ? endWeekObj.intervalText.split('–')[1] : '';
        execValueStr =
          sText && eText
            ? `V. ${activity.executionWeek}–${endW} (${sText}–${eText})`
            : `V. ${activity.executionWeek}–${endW}`;
      }
    } else if (activity.exactDate) {
      execValueStr += ` • Exakt datum: ${window.DateUtils.formatExactDateLong(
        activity.exactDate
      )}`;
    }

    const planValueStr = activity.planningWeek
      ? planWeekObj
        ? `V. ${activity.planningWeek} (${planWeekObj.intervalText})`
        : `V. ${activity.planningWeek}`
      : 'Ingen planeringsvecka angiven';

    const todayStr = window.DateUtils.formatSwedishDate(new Date().toISOString());
    const directAttachments = Array.isArray(activity.attachments)
      ? activity.attachments
      : [];

    let subActivitiesHtml = '';
    if (
      activity.isMultiActivity &&
      Array.isArray(activity.subActivities) &&
      activity.subActivities.length > 0
    ) {
      const sortedSubs = sortSubActivitiesChronologically(activity.subActivities);
      const cardsHtml = sortedSubs
        .map(({ sub }, idx) => {
          const subWObj = weekMap.get(Number(sub.week));
          const subInterval = subWObj ? ` (${subWObj.intervalText})` : '';
          const subDateStr = sub.exactDate
            ? ` • 📅 ${window.DateUtils.formatExactDateLong(sub.exactDate)}`
            : '';
          const subResp = sub.responsible || activity.responsible || 'Ej angiven';
          const subDesc =
            sub.description || 'Ingen ytterligare beskrivning angiven för delaktiviteten.';
          const subAttHtml = formatPrintAttachmentsListHtml(
            sub.attachments,
            'Bifogade filer för delaktiviteten'
          );

          return `
            <article class="print-subactivity-card">
              <div class="print-subactivity-top">
                <h4 class="print-subactivity-title">Delaktivitet ${idx + 1}: ${escapeHtml(
            sub.title
          )}</h4>
                <span class="print-subactivity-when">V. ${escapeHtml(
                  sub.week
                )}${escapeHtml(subInterval)}${escapeHtml(subDateStr)}</span>
              </div>
              <div class="print-subactivity-meta">
                <strong>Ansvarig:</strong> ${escapeHtml(subResp)}
              </div>
              <p class="print-description-text">${escapeHtml(subDesc)}</p>
              ${subAttHtml}
            </article>
          `;
        })
        .join('');

      subActivitiesHtml = `
        <div>
          <h3 class="print-subactivities-section-title">
            Samtliga delaktiviteter i temat (${sortedSubs.length} st – i kronologisk ordning)
          </h3>
          <div class="print-subactivities-stack">
            ${cardsHtml}
          </div>
        </div>
      `;
    }

    return `
      <div class="print-sheet-doc print-activity-sheet">
        <header class="print-doc-header">
          <div>
            <div class="print-doc-school-label">${escapeHtml(
              school ? school.name : 'Skolåret.se'
            )} • Läsår ${escapeHtml(plan.academicYear)}</div>
            <h1 class="print-doc-main-title">${escapeHtml(activity.title)}</h1>
            <p class="print-doc-subtitle">Planering: <strong>${escapeHtml(
              plan.name
            )}</strong> • ${escapeHtml(termName)}</p>
          </div>
          <div class="print-doc-header-right">
            <div><strong>Utskriftsdatum:</strong> ${escapeHtml(todayStr)}</div>
            <div>Skolåret.se – Aktivitetsblad (Läsläge)</div>
          </div>
        </header>

        <div class="print-badges-row">
          <span class="activity-label-pill label-theme-${labelMeta.id}">${escapeHtml(
      labelMeta.name
    )}</span>
          <span class="badge status-badge status-${statusMeta.id}">${escapeHtml(
      statusMeta.id === 'completed' ? `✓ ${statusMeta.name}` : statusMeta.name
    )}</span>
          <span class="badge badge-blue">${escapeHtml(rowName)}</span>
          ${
            activity.isMultiActivity
              ? `<span class="badge badge-theme">Temaplanering • ${
                  (activity.subActivities || []).length
                } delaktiviteter</span>`
              : '<span class="badge badge-neutral">Enskild aktivitet</span>'
          }
        </div>

        <div class="print-meta-grid">
          <div class="print-meta-box">
            <span class="print-meta-label">${
              activity.isMultiActivity ? 'Temats tidsperiod' : 'Genomförande'
            }</span>
            <span class="print-meta-value">${escapeHtml(execValueStr)}</span>
          </div>
          <div class="print-meta-box">
            <span class="print-meta-label">Vecka för planeringsstart</span>
            <span class="print-meta-value">${escapeHtml(planValueStr)}</span>
          </div>
          <div class="print-meta-box">
            <span class="print-meta-label">Placering / Rad</span>
            <span class="print-meta-value">${escapeHtml(rowName)}</span>
          </div>
          <div class="print-meta-box">
            <span class="print-meta-label">Ansvarig</span>
            <span class="print-meta-value">${escapeHtml(
              activity.responsible || 'Ej angiven'
            )}</span>
          </div>
        </div>

        <div class="print-section-box">
          <h3 class="print-section-heading">${
            activity.isMultiActivity ? 'Övergripande beskrivning av temat' : 'Beskrivning'
          }</h3>
          <p class="print-description-text">${escapeHtml(
            activity.description || 'Ingen ytterligare beskrivning angiven.'
          )}</p>
        </div>

        ${
          String(activity.lessonsLearned || '').trim()
            ? `<div class="print-section-box print-lessons-box">
                 <h3 class="print-section-heading" style="color:#92400e;">Lärdomar till nästa år</h3>
                 <p class="print-description-text">${escapeHtml(
                   String(activity.lessonsLearned).trim()
                 )}</p>
               </div>`
            : ''
        }

        ${formatPrintAttachmentsListHtml(
          directAttachments,
          'Bifogade filer & dokument på aktiviteten'
        )}

        ${subActivitiesHtml}
      </div>
    `;
  }

  function buildPlanPrintHtml(school, plan, viewMode = 'list') {
    const term = plan.selectedTerm || 'ht';
    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(plan.academicYear, 2026);
    const year = term === 'vt' ? vtYear : htYear;
    const termName =
      term === 'full'
        ? `Hela läsåret ${plan.academicYear}`
        : term === 'ht'
        ? `Hösttermin ${htYear}`
        : `Vårtermin ${vtYear}`;
    const termWeekData = getTermWeekDataForPlan(plan, term);
    const weekMap = new Map();
    termWeekData.weeks.forEach((w) => {
      if (!w.isDivider) {
        weekMap.set(`${w.term}-${w.weekNumber}`, w);
      }
    });
    const lookupPrintWeek = (actTerm, weekNum) =>
      weekMap.get(`${actTerm === 'vt' ? 'vt' : 'ht'}-${weekNum}`) || null;

    const rows = window.DataService.plans.getRowsForPlan(plan.id);
    const rowMap = new Map();
    rows.forEach((r) => rowMap.set(r.id, r));

    const allTermActivities = window.DataService.activities.getActivitiesByTerm(
      plan.id,
      term
    );
    const activeQuery = String(appState.planSearchQuery || '').trim();

    // Tillämpa eventuella aktiva filter så att utskriften speglar urvalet (eller hela terminen)
    const activitiesToPrint = allTermActivities.filter((a) => {
      if (viewMode === 'list') {
        const matchRow =
          appState.listCategoryFilter === 'all' || a.rowId === appState.listCategoryFilter;
        const matchLabel =
          appState.listLabelFilter === 'all' ||
          getLabelMeta(a.labelId).id === appState.listLabelFilter;
        if (!matchRow || !matchLabel) return false;
      }
      if (activeQuery && !doesActivityMatchPlanSearch(a, activeQuery)) {
        return false;
      }
      return true;
    });

    const filterNotes = [];
    if (viewMode === 'list' && appState.listCategoryFilter !== 'all') {
      const r = rowMap.get(appState.listCategoryFilter);
      if (r) filterNotes.push(`Rad: ${r.name}`);
    }
    if (viewMode === 'list' && appState.listLabelFilter !== 'all') {
      filterNotes.push(`Etikett: ${getLabelMeta(appState.listLabelFilter).name}`);
    }
    if (activeQuery) {
      filterNotes.push(`Sökfilter: "${activeQuery}"`);
    }

    const todayStr = window.DateUtils.formatSwedishDate(new Date().toISOString());

    // Vid utskrift av Översiktsvyn: bygg även en kompakt, A4-anpassad veckoöversiktstabell överst
    let overviewMatrixHtml = '';
    if (viewMode === 'overview') {
      const selectableRows = rows.filter((r) => r.id !== 'borja_planera');
      const activeWeeks = termWeekData.weeks.filter(
        (w) =>
          !w.isDivider &&
          activitiesToPrint.some((act) => {
            if ((act.term === 'vt' ? 'vt' : 'ht') !== w.term) return false;
            if (act.planningWeek === w.weekNumber) return true;
            if (act.isMultiActivity) {
              const endW = act.endWeek || act.executionWeek;
              return w.weekNumber >= act.executionWeek && w.weekNumber <= endW;
            }
            return act.executionWeek === w.weekNumber;
          })
      );

      if (activeWeeks.length > 0) {
        const rowHeadersHtml = selectableRows
          .map((r) => `<th>${escapeHtml(r.name)}</th>`)
          .join('');

        const bodyRowsHtml = activeWeeks
          .map((w) => {
            const planningItems = activitiesToPrint
              .filter(
                (act) =>
                  (act.term === 'vt' ? 'vt' : 'ht') === w.term &&
                  act.planningWeek === w.weekNumber
              )
              .map(
                (act) =>
                  `<div>• <strong>${escapeHtml(act.title)}</strong> (inför V. ${
                    act.executionWeek
                  })</div>`
              )
              .join('');

            const execColsHtml = selectableRows
              .map((r) => {
                const cellActs = activitiesToPrint.filter((act) => {
                  if ((act.term === 'vt' ? 'vt' : 'ht') !== w.term) return false;
                  if (act.rowId !== r.id) return false;
                  if (act.isMultiActivity) {
                    const endW = act.endWeek || act.executionWeek;
                    return w.weekNumber >= act.executionWeek && w.weekNumber <= endW;
                  }
                  return act.executionWeek === w.weekNumber;
                });

                const cellHtml = cellActs
                  .map((act) => {
                    const lbl = getLabelMeta(act.labelId);
                    const datePart = act.exactDate
                      ? ` (${window.DateUtils.formatExactDateShort(act.exactDate)})`
                      : '';
                    return `<div><strong>${escapeHtml(act.title)}</strong>${escapeHtml(
                      datePart
                    )} <span style="color:#475569;">[${escapeHtml(lbl.name)}]</span></div>`;
                  })
                  .join('');

                return `<td>${cellHtml || '–'}</td>`;
              })
              .join('');

            return `
              <tr>
                <td><strong>V. ${w.weekNumber}</strong><br/><span style="color:#475569;">${escapeHtml(
              w.intervalText
            )}</span></td>
                <td>${planningItems || '–'}</td>
                ${execColsHtml}
              </tr>
            `;
          })
          .join('');

        overviewMatrixHtml = `
          <section class="print-overview-matrix-section">
            <h2 class="print-subactivities-section-title" style="margin-top:0;">
              Veckoöversikt – ${escapeHtml(termName)} (Veckor med planering eller genomförande)
            </h2>
            <table class="print-overview-matrix-table">
              <thead>
                <tr>
                  <th style="width: 110px;">Vecka</th>
                  <th>Planera (Planeringsstart)</th>
                  ${rowHeadersHtml}
                </tr>
              </thead>
              <tbody>
                ${bodyRowsHtml}
              </tbody>
            </table>
          </section>
        `;
      }
    }

    // Bygg kronologisk aktivitetslista där ALLA TEMAN AUTOMATISKT FÄLLS UT med samtliga delaktiviteter
    let activitiesListHtml = '';
    if (activitiesToPrint.length === 0) {
      activitiesListHtml = `
        <div class="print-section-box">
          <p class="print-description-text">Inga aktiviteter att visa för valt urval i denna termin.</p>
        </div>
      `;
    } else {
      const itemsHtml = activitiesToPrint
        .map((act) => {
          const actTerm = act.term === 'vt' ? 'vt' : 'ht';
          const labelMeta = getLabelMeta(act.labelId);
          const rowObj = rowMap.get(act.rowId);
          const rowName = rowObj ? rowObj.name : 'Att genomföra';
          const execWObj = lookupPrintWeek(actTerm, act.executionWeek);
          const endWObj = act.endWeek ? lookupPrintWeek(actTerm, act.endWeek) : execWObj;

          let periodStr = execWObj
            ? `V. ${act.executionWeek} (${execWObj.intervalText})`
            : `V. ${act.executionWeek}`;
          if (act.isMultiActivity && act.endWeek && act.endWeek > act.executionWeek) {
            const sPart = execWObj ? execWObj.intervalText.split('–')[0] : '';
            const ePart = endWObj ? endWObj.intervalText.split('–')[1] : '';
            periodStr =
              sPart && ePart
                ? `V. ${act.executionWeek}–${act.endWeek} (${sPart}–${ePart})`
                : `V. ${act.executionWeek}–${act.endWeek}`;
          } else if (act.exactDate) {
            periodStr += ` • 📅 ${window.DateUtils.formatExactDateShort(act.exactDate)}`;
          }

          const planStr = act.planningWeek
            ? `Planeringsstart: V. ${act.planningWeek}`
            : 'Ingen planeringsvecka';

          const directAtts = Array.isArray(act.attachments) ? act.attachments : [];
          const directAttNames =
            directAtts.length > 0
              ? `<div style="font-size:0.82rem; color:#334155; margin-top:0.35rem;"><strong>Bifogade filer:</strong> ${directAtts
                  .map((a) => escapeHtml(a.name))
                  .join(', ')}</div>`
              : '';

          let expandedSubsHtml = '';
          if (
            act.isMultiActivity &&
            Array.isArray(act.subActivities) &&
            act.subActivities.length > 0
          ) {
            const sortedSubs = sortSubActivitiesChronologically(act.subActivities);
            const subCards = sortedSubs
              .map(({ sub }, sIdx) => {
                const subW = lookupPrintWeek(actTerm, Number(sub.week));
                const subInt = subW ? ` (${subW.intervalText})` : '';
                const subDate = sub.exactDate
                  ? ` • 📅 ${window.DateUtils.formatExactDateShort(sub.exactDate)}`
                  : '';
                const subAtts = Array.isArray(sub.attachments) ? sub.attachments : [];
                const subAttLine =
                  subAtts.length > 0
                    ? `<div style="font-size:0.8rem; color:#334155; margin-top:0.25rem;"><strong>Filer:</strong> ${subAtts
                        .map((a) => escapeHtml(a.name))
                        .join(', ')}</div>`
                    : '';

                return `
                  <div class="print-subactivity-card">
                    <div class="print-subactivity-top">
                      <h4 class="print-subactivity-title">Del ${sIdx + 1}: ${escapeHtml(
                  sub.title
                )}</h4>
                      <span class="print-subactivity-when">V. ${escapeHtml(
                        sub.week
                      )}${escapeHtml(subInt)}${escapeHtml(subDate)}</span>
                    </div>
                    <div class="print-subactivity-meta">
                      <strong>Ansvarig:</strong> ${escapeHtml(
                        sub.responsible || act.responsible || 'Ej angiven'
                      )}
                    </div>
                    ${
                      sub.description
                        ? `<p class="print-description-text">${escapeHtml(sub.description)}</p>`
                        : ''
                    }
                    ${subAttLine}
                  </div>
                `;
              })
              .join('');

            expandedSubsHtml = `
              <div class="print-plan-nested-subs">
                <div style="font-family:var(--font-heading); font-size:0.85rem; font-weight:800; color:#1e293b;">
                  Delaktiviteter i temat (${sortedSubs.length} st):
                </div>
                ${subCards}
              </div>
            `;
          }

          const isThemeWithSubs = Boolean(
            act.isMultiActivity &&
              Array.isArray(act.subActivities) &&
              act.subActivities.length > 0
          );

          return `
            <article class="print-plan-activity-item label-theme-${labelMeta.id}${
            isThemeWithSubs ? ' is-theme-print-item' : ''
          }">
              <div class="print-plan-activity-header">
                <div class="print-plan-activity-title-group">
                  <h3 class="print-plan-activity-title">${escapeHtml(act.title)}</h3>
                  <span class="activity-label-pill label-theme-${labelMeta.id}">${escapeHtml(
            labelMeta.name
          )}</span>
                  <span class="badge badge-blue">${escapeHtml(rowName)}</span>
                  ${
                    act.isMultiActivity
                      ? `<span class="badge badge-theme">Tema • ${
                          (act.subActivities || []).length
                        } delaktiviteter</span>`
                      : ''
                  }
                </div>
                <span class="print-subactivity-when">${escapeHtml(periodStr)}</span>
              </div>

              <div class="print-plan-activity-meta-line">
                <span><strong>Ansvarig:</strong> ${escapeHtml(
                  act.responsible || 'Ej angiven'
                )}</span>
                <span>•</span>
                <span>${escapeHtml(planStr)}</span>
              </div>

              ${
                act.description
                  ? `<p class="print-description-text">${escapeHtml(act.description)}</p>`
                  : ''
              }
              ${directAttNames}
              ${expandedSubsHtml}
            </article>
          `;
        })
        .join('');

      activitiesListHtml = `
        <section>
          ${
            viewMode === 'overview'
              ? `<h2 class="print-subactivities-section-title">Detaljerad kronologisk förteckning (inklusive samtliga delaktiviteter)</h2>`
              : ''
          }
          <div class="print-plan-activities-list">
            ${itemsHtml}
          </div>
        </section>
      `;
    }

    return `
      <div class="print-sheet-doc print-plan-sheet">
        <header class="print-doc-header">
          <div>
            <div class="print-doc-school-label">${escapeHtml(
              school ? school.name : 'Skolåret.se'
            )} • Läsår ${escapeHtml(plan.academicYear)}</div>
            <h1 class="print-doc-main-title">${escapeHtml(plan.name)} – ${escapeHtml(
      termName
    )}</h1>
            <p class="print-doc-subtitle">
              ${
                viewMode === 'overview'
                  ? 'Terminsöversikt & kronologisk sammanställning'
                  : 'Kronologisk aktivitetslista (med alla teman och delaktiviteter utfällda)'
              }
              • ${activitiesToPrint.length} ${
      activitiesToPrint.length === 1 ? 'aktivitet' : 'aktiviteter'
    }
              ${
                filterNotes.length > 0
                  ? ` • Aktiva filter: ${escapeHtml(filterNotes.join(', '))}`
                  : ''
              }
            </p>
          </div>
          <div class="print-doc-header-right">
            <div><strong>Utskriftsdatum:</strong> ${escapeHtml(todayStr)}</div>
            <div>Skolåret.se – Terminsutskrift</div>
          </div>
        </header>

        ${overviewMatrixHtml}
        ${activitiesListHtml}
      </div>
    `;
  }

  function triggerPrintSheet(mode) {
    if (!els.printSheetContainer) return;
    if (printFallbackTimer) {
      clearTimeout(printFallbackTimer);
      printFallbackTimer = null;
    }

    els.printSheetContainer.hidden = false;
    document.body.classList.add('is-printing');
    document.body.dataset.printMode = mode;

    // Anropa webbläsarens utskrifts-/PDF-dialog och garantera uppstädning efteråt
    window.print();

    printFallbackTimer = setTimeout(() => {
      cleanupPrintSheet();
    }, 1500);
  }

  function cleanupPrintSheet() {
    if (printFallbackTimer) {
      clearTimeout(printFallbackTimer);
      printFallbackTimer = null;
    }
    if (window.PrintPoster && typeof window.PrintPoster.resetDynamicPageStyle === 'function') {
      window.PrintPoster.resetDynamicPageStyle();
    }
    document.body.classList.remove('is-printing');
    delete document.body.dataset.printMode;
    if (els.printSheetContainer) {
      els.printSheetContainer.hidden = true;
      els.printSheetContainer.innerHTML = '';
    }
  }

  function handlePrintActivityFromModal() {
    const modalPlanId = getModalPlanId();
    if (!modalPlanId || !appState.currentModalActivityId) return;
    const school = getActiveSchool();
    const plan = getModalPlan();
    const activity = window.DataService.activities.getActivityById(
      modalPlanId,
      appState.currentModalActivityId
    );
    if (!plan || !activity || !els.printSheetContainer) return;

    if (window.PrintPoster && typeof window.PrintPoster.resetDynamicPageStyle === 'function') {
      window.PrintPoster.resetDynamicPageStyle();
    }
    els.printSheetContainer.innerHTML = buildActivityPrintHtml(school, plan, activity);
    triggerPrintSheet('activity');
  }

  function handlePrintCurrentPlanA4() {
    const school = getActiveSchool();
    const plan = getActivePlan();
    if (!plan || !els.printSheetContainer) return;

    if (window.PrintPoster && typeof window.PrintPoster.resetDynamicPageStyle === 'function') {
      window.PrintPoster.resetDynamicPageStyle();
    }
    const viewMode = appState.activeView === 'list' ? 'list' : 'overview';
    els.printSheetContainer.innerHTML = buildPlanPrintHtml(school, plan, viewMode);
    triggerPrintSheet(viewMode === 'list' ? 'plan-list' : 'plan-overview');
  }

  function openA3PosterPreviewModal() {
    const school = getActiveSchool();
    const plan = getActivePlan();
    if (!plan || !window.PrintPoster || !els.a3PreviewModalBackdrop || !els.a3PreviewStage) {
      return;
    }
    els.a3PreviewStage.innerHTML = window.PrintPoster.buildA3PosterHtml({
      school,
      plan,
      dataService: window.DataService,
      dateUtils: window.DateUtils,
      schoolCalendar: window.SchoolCalendar
    });
    els.a3PreviewModalBackdrop.hidden = false;
    syncBodyScrollLock();
  }

  function closeA3PosterPreviewModal() {
    if (els.a3PreviewModalBackdrop) {
      els.a3PreviewModalBackdrop.hidden = true;
    }
    if (els.a3PreviewStage) {
      els.a3PreviewStage.innerHTML = '';
    }
    syncBodyScrollLock();
  }

  function handlePrintCurrentPlanA3() {
    const school = getActiveSchool();
    const plan = getActivePlan();
    if (!plan || !els.printSheetContainer || !window.PrintPoster) return;

    window.PrintPoster.applyA3LandscapePageStyle();
    els.printSheetContainer.innerHTML = window.PrintPoster.buildA3PosterHtml({
      school,
      plan,
      dataService: window.DataService,
      dateUtils: window.DateUtils,
      schoolCalendar: window.SchoolCalendar
    });
    triggerPrintSheet('plan-a3-poster');
  }

  function handleWindowBeforePrint() {
    // Om utskriften redan förberetts via någon av "Skriv ut / Spara PDF"-knapparna, behåll den
    if (document.body.classList.contains('is-printing') && els.printSheetContainer && !els.printSheetContainer.hidden) {
      return;
    }
    const school = getActiveSchool();

    if (
      els.activityModalBackdrop &&
      !els.activityModalBackdrop.hidden &&
      appState.currentModalActivityId &&
      els.printSheetContainer
    ) {
      const modalPlan = getModalPlan();
      if (modalPlan) {
        if (window.PrintPoster && typeof window.PrintPoster.resetDynamicPageStyle === 'function') {
          window.PrintPoster.resetDynamicPageStyle();
        }
        const activity = window.DataService.activities.getActivityById(
          modalPlan.id,
          appState.currentModalActivityId
        );
        if (activity) {
          els.printSheetContainer.innerHTML = buildActivityPrintHtml(school, modalPlan, activity);
          els.printSheetContainer.hidden = false;
          document.body.classList.add('is-printing');
          document.body.dataset.printMode = 'activity';
          return;
        }
      }
    }

    if (appState.isFileLibraryOpen || appState.isSchoolOverviewOpen) {
      return;
    }
    const plan = getActivePlan();
    if (!plan || !els.printSheetContainer) return;

    if (window.PrintPoster && typeof window.PrintPoster.resetDynamicPageStyle === 'function') {
      window.PrintPoster.resetDynamicPageStyle();
    }

    const viewMode = appState.activeView === 'list' ? 'list' : 'overview';
    els.printSheetContainer.innerHTML = buildPlanPrintHtml(school, plan, viewMode);
    els.printSheetContainer.hidden = false;
    document.body.classList.add('is-printing');
    document.body.dataset.printMode = viewMode === 'list' ? 'plan-list' : 'plan-overview';
  }

  // =========================================================================
  // MODAL 11: Skolans läsårstider, lov & studiedagar (Etapp 1, C1)
  // =========================================================================

  function openSchoolCalendarModal(academicYearOverride = null) {
    if (!appState.currentSchoolId || !els.schoolCalendarModalBackdrop) return;
    const defaultYear =
      academicYearOverride ||
      (appState.schoolAcademicYearFilter && appState.schoolAcademicYearFilter !== 'all'
        ? appState.schoolAcademicYearFilter
        : '2026/2027');

    appState.calendarModalYear = defaultYear;

    // Säkerställ att alla skolans läsår finns valbara i modalens läsårsväljare
    const schoolPlans = window.DataService.plans.getPlansForSchool(
      appState.currentSchoolId,
      { academicYear: 'all' }
    );
    schoolPlans.forEach((p) => {
      if (p.academicYear) {
        ensureAcademicYearOptionExists(els.selectCalAcademicYear, p.academicYear);
      }
    });
    ensureAcademicYearOptionExists(els.selectCalAcademicYear, defaultYear);
    els.selectCalAcademicYear.value = defaultYear;

    loadSchoolCalendarModalForYear(defaultYear);

    els.schoolCalendarModalBackdrop.hidden = false;
    syncBodyScrollLock();
  }

  function closeSchoolCalendarModal() {
    if (els.schoolCalendarModalBackdrop) {
      els.schoolCalendarModalBackdrop.hidden = true;
    }
    appState.calendarDraft = null;
    syncBodyScrollLock();
  }

  function loadSchoolCalendarModalForYear(academicYear) {
    if (!appState.currentSchoolId || !window.DataService.calendar) return;
    const cal = window.DataService.calendar.getCalendar(
      appState.currentSchoolId,
      academicYear
    );
    appState.calendarDraft = JSON.parse(JSON.stringify(cal));

    if (els.calModePill) {
      els.calModePill.textContent = appState.isEditMode
        ? 'Redigeringsläge'
        : 'Läsläge (skrivskyddad)';
      els.calModePill.className = appState.isEditMode
        ? 'badge badge-orange'
        : 'badge badge-neutral';
    }

    if (!appState.isEditMode) {
      els.calReadView.hidden = false;
      els.calEditForm.hidden = true;
      renderSchoolCalendarReadView(cal);
    } else {
      els.calReadView.hidden = true;
      els.calEditForm.hidden = false;
      els.inputCalHtStart.value = cal.htStartDate || '';
      els.inputCalHtEnd.value = cal.htEndDate || '';
      els.inputCalVtStart.value = cal.vtStartDate || '';
      els.inputCalVtEnd.value = cal.vtEndDate || '';
      els.inputNewBreakName.value = '';
      els.inputNewBreakStart.value = '';
      els.inputNewBreakEnd.value = '';
      els.inputNewStudydayDate.value = '';
      els.inputNewStudydayLabel.value = '';
      renderSchoolCalendarEditLists();
    }
  }

  function renderSchoolCalendarReadView(cal) {
    const fmt = (d) =>
      d && window.DateUtils ? window.DateUtils.formatSwedishDate(d) : d || 'Ej angivet';

    els.calReadHtDates.textContent = `${fmt(cal.htStartDate)} – ${fmt(cal.htEndDate)}`;
    els.calReadVtDates.textContent = `${fmt(cal.vtStartDate)} – ${fmt(cal.vtEndDate)}`;

    // Lovlista
    els.calReadBreaksList.innerHTML = '';
    if (!Array.isArray(cal.breaks) || cal.breaks.length === 0) {
      els.calReadBreaksList.innerHTML =
        '<li class="cal-item-li"><span class="cal-item-dates">Inga lov inlagda för detta läsår.</span></li>';
    } else {
      cal.breaks.forEach((brk) => {
        const sum = window.SchoolCalendar
          ? window.SchoolCalendar.formatBreakSummary(brk)
          : { dateRangeText: `${brk.startDate} – ${brk.endDate}`, weekText: '' };
        const li = document.createElement('li');
        li.className = 'cal-item-li';
        li.innerHTML = `
          <div class="cal-item-main">
            <span class="cal-item-name">${escapeHtml(brk.name)}</span>
            <span class="cal-item-dates">${escapeHtml(sum.dateRangeText)}</span>
          </div>
          ${
            sum.weekText
              ? `<span class="cal-item-week-pill">${escapeHtml(sum.weekText)}</span>`
              : ''
          }
        `;
        els.calReadBreaksList.appendChild(li);
      });
    }

    // Studiedagslista
    els.calReadStudydaysList.innerHTML = '';
    if (!Array.isArray(cal.studyDays) || cal.studyDays.length === 0) {
      els.calReadStudydaysList.innerHTML =
        '<li class="cal-item-li"><span class="cal-item-dates">Inga studiedagar inlagda för detta läsår.</span></li>';
    } else {
      cal.studyDays.forEach((sd) => {
        const longDate = window.DateUtils
          ? window.DateUtils.formatExactDateLong(sd.date)
          : sd.date;
        const wInfo = window.DateUtils
          ? window.DateUtils.getWeekInfoFromISODate(sd.date)
          : null;
        const yearStr = sd.date ? sd.date.slice(0, 4) : '';
        const li = document.createElement('li');
        li.className = 'cal-item-li';
        li.innerHTML = `
          <div class="cal-item-main">
            <span class="cal-item-name">${escapeHtml(sd.label || 'Studiedag')}</span>
            <span class="cal-item-dates">${escapeHtml(longDate)} ${escapeHtml(yearStr)}</span>
          </div>
          ${
            wInfo
              ? `<span class="cal-item-week-pill is-studyday">V. ${wInfo.weekNumber}</span>`
              : ''
          }
        `;
        els.calReadStudydaysList.appendChild(li);
      });
    }
  }

  function renderSchoolCalendarEditLists() {
    if (!appState.calendarDraft) return;
    const cal = appState.calendarDraft;

    // Redigerbar lovlista
    els.calEditBreaksList.innerHTML = '';
    if (!Array.isArray(cal.breaks) || cal.breaks.length === 0) {
      els.calEditBreaksList.innerHTML =
        '<div class="checklist-empty-msg">Inga lov inlagda ännu. Lägg till ett lov nedan.</div>';
    } else {
      cal.breaks.forEach((brk, idx) => {
        const sum = window.SchoolCalendar
          ? window.SchoolCalendar.formatBreakSummary(brk)
          : { dateRangeText: `${brk.startDate} – ${brk.endDate}`, weekText: '' };
        const row = document.createElement('div');
        row.className = 'cal-edit-item-row';
        row.innerHTML = `
          <div class="cal-item-main">
            <span class="cal-item-name">${escapeHtml(brk.name)}</span>
            <span class="cal-item-dates">${escapeHtml(sum.dateRangeText)}${
          sum.weekText ? ` (${escapeHtml(sum.weekText)})` : ''
        }</span>
          </div>
          <button type="button" class="btn btn-danger-ghost btn-sm" data-remove-break="${idx}">
            Ta bort
          </button>
        `;
        const rmBtn = row.querySelector('[data-remove-break]');
        rmBtn.addEventListener('click', () => {
          cal.breaks.splice(idx, 1);
          renderSchoolCalendarEditLists();
        });
        els.calEditBreaksList.appendChild(row);
      });
    }

    // Redigerbar studiedagslista
    els.calEditStudydaysList.innerHTML = '';
    if (!Array.isArray(cal.studyDays) || cal.studyDays.length === 0) {
      els.calEditStudydaysList.innerHTML =
        '<div class="checklist-empty-msg">Inga studiedagar inlagda ännu. Lägg till en studiedag nedan.</div>';
    } else {
      cal.studyDays.forEach((sd, idx) => {
        const longDate = window.DateUtils
          ? window.DateUtils.formatExactDateLong(sd.date)
          : sd.date;
        const wInfo = window.DateUtils
          ? window.DateUtils.getWeekInfoFromISODate(sd.date)
          : null;
        const row = document.createElement('div');
        row.className = 'cal-edit-item-row';
        row.innerHTML = `
          <div class="cal-item-main">
            <span class="cal-item-name">${escapeHtml(sd.label || 'Studiedag')}</span>
            <span class="cal-item-dates">${escapeHtml(longDate)} ${escapeHtml(
          sd.date ? sd.date.slice(0, 4) : ''
        )}${wInfo ? ` (V. ${wInfo.weekNumber})` : ''}</span>
          </div>
          <button type="button" class="btn btn-danger-ghost btn-sm" data-remove-studyday="${idx}">
            Ta bort
          </button>
        `;
        const rmBtn = row.querySelector('[data-remove-studyday]');
        rmBtn.addEventListener('click', () => {
          cal.studyDays.splice(idx, 1);
          renderSchoolCalendarEditLists();
        });
        els.calEditStudydaysList.appendChild(row);
      });
    }
  }

  function handleAddCalendarBreak() {
    if (!appState.isEditMode || !appState.calendarDraft) return;
    const name = els.inputNewBreakName.value.trim();
    const startDate = els.inputNewBreakStart.value;
    const endDate = els.inputNewBreakEnd.value || startDate;

    if (!name || !startDate) {
      showToast('Ange namn och startdatum för lovet.');
      if (!name) els.inputNewBreakName.focus();
      else els.inputNewBreakStart.focus();
      return;
    }

    appState.calendarDraft.breaks.push({
      id: 'brk-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      name,
      startDate: startDate <= endDate ? startDate : endDate,
      endDate: endDate >= startDate ? endDate : startDate
    });
    appState.calendarDraft.breaks.sort((a, b) => a.startDate.localeCompare(b.startDate));

    els.inputNewBreakName.value = '';
    els.inputNewBreakStart.value = '';
    els.inputNewBreakEnd.value = '';
    renderSchoolCalendarEditLists();
    els.inputNewBreakName.focus();
  }

  function handleAddCalendarStudyDay() {
    if (!appState.isEditMode || !appState.calendarDraft) return;
    const date = els.inputNewStudydayDate.value;
    const label = els.inputNewStudydayLabel.value.trim() || 'Studiedag';

    if (!date) {
      showToast('Välj datum för studiedagen.');
      els.inputNewStudydayDate.focus();
      return;
    }

    appState.calendarDraft.studyDays.push({
      id: 'sd-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      date,
      label
    });
    appState.calendarDraft.studyDays.sort((a, b) => a.date.localeCompare(b.date));

    els.inputNewStudydayDate.value = '';
    els.inputNewStudydayLabel.value = '';
    renderSchoolCalendarEditLists();
    els.inputNewStudydayDate.focus();
  }

  function handleResetCalendarDefault() {
    if (!appState.isEditMode || !appState.currentSchoolId) return;
    if (
      window.confirm(
        `Vill du återställa läsårstider, lov och studiedagar för ${appState.calendarModalYear} till standardvärden?`
      )
    ) {
      window.DataService.calendar.resetCalendarToDefault(
        appState.currentSchoolId,
        appState.calendarModalYear
      );
      loadSchoolCalendarModalForYear(appState.calendarModalYear);
      renderAuthenticatedApp();
      showToast(`Standardtider för ${appState.calendarModalYear} har återställts.`);
    }
  }

  function handleSaveSchoolCalendar(e) {
    e.preventDefault();
    if (!appState.isEditMode || !appState.currentSchoolId || !appState.calendarDraft) return;

    // Fånga eventuellt ofärdigt lov/studiedag om användaren skrev i fälten utan att trycka "+ Lägg till"
    if (els.inputNewBreakName.value.trim() && els.inputNewBreakStart.value) {
      handleAddCalendarBreak();
    }
    if (els.inputNewStudydayDate.value) {
      handleAddCalendarStudyDay();
    }

    const updated = {
      ...appState.calendarDraft,
      htStartDate: els.inputCalHtStart.value,
      htEndDate: els.inputCalHtEnd.value,
      vtStartDate: els.inputCalVtStart.value,
      vtEndDate: els.inputCalVtEnd.value
    };

    const res = window.DataService.calendar.saveCalendar(
      appState.currentSchoolId,
      appState.calendarModalYear,
      updated
    );
    if (!res.ok) {
      showToast(res.error || 'Kunde inte spara läsårstider.');
      return;
    }

    closeSchoolCalendarModal();
    renderAuthenticatedApp();
    showToast(`Läsårstider och lov för ${appState.calendarModalYear} har sparats!`);
  }

  // =========================================================================
  // Hjälpfunktioner
  // =========================================================================

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast-msg';
    toast.textContent = message;
    els.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, 2800);
  }

  /**
   * Visar en tydlig toast med klickbar "Ångra"-knapp (t.ex. i 7 sekunder efter dra-och-släpp).
   */
  function showUndoToast(message, onUndo, durationMs = 7000) {
    // Rensa eventuell tidigare aktiv Ångra-toast så att det alltid är tydligt vilken flytt som ångras
    els.toastContainer
      .querySelectorAll('.toast-with-action')
      .forEach((oldToast) => oldToast.remove());

    const toast = document.createElement('div');
    toast.className = 'toast-msg toast-with-action';

    const textSpan = document.createElement('span');
    textSpan.textContent = message;

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'toast-undo-btn';
    undoBtn.textContent = 'Ångra';

    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.22s ease';
      setTimeout(() => toast.remove(), 220);
    };

    const timer = setTimeout(dismiss, durationMs);

    undoBtn.addEventListener('click', () => {
      clearTimeout(timer);
      dismiss();
      if (typeof onUndo === 'function') {
        onUndo();
      }
    });

    toast.appendChild(textSpan);
    toast.appendChild(undoBtn);
    els.toastContainer.appendChild(toast);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
