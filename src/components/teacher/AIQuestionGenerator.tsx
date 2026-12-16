"use client";
import React, { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  SparklesIcon,
  DocumentArrowUpIcon,
  PhotoIcon,
  DocumentTextIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
  CameraIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/outline";
import { apiFetch } from "../../lib/api";
import SmartImportPreviewModal from "./SmartImportPreviewModal";
import MathText from "@/components/ui/MathText";
import EquationEditor from "@/components/ui/EquationEditor";
import { useClassValues, useSubjects } from "@/lib/tenant/context";

// Reuse constants from Smart Import
const FALLBACK_SUBJECT_OPTIONS = [
  "Mathematics",
  "Physics",
  "Chemistry",
  "Biology",
  "Science",
  "Social Science",
  "English",
  "Hindi",
  "Computer Science",
  "Economics",
  "Accountancy",
  "Business Studies",
  "History",
  "Geography",
  "Civics",
];

/* Tenant-aware below: the organization's own list when it has configured one,
   this list when it has not. See lib/tenant/context.ts. */
const FALLBACK_CLASS_OPTIONS = ["6", "7", "8", "9", "10", "11", "12"];

const BOARD_OPTIONS = [
  "CBSE",
  "ICSE",
  "GSEB",
  "MH Board",
  "UP Board",
  "Bihar Board",
  "IB",
  "Cambridge",
  "JEE",
  "NEET",
  "Olympiad",
  "Scholarships",
];

const PYQ_EXAMS = ["JEE Main", "JEE Advanced", "NEET", "CBSE Board", "ICSE Board", "Olympiad"];
const PYQ_SHIFTS = ["Morning Shift", "Afternoon Shift", "Paper 1", "Paper 2"];
const CURRENT_YEAR = new Date().getFullYear();
const PYQ_YEARS = Array.from({ length: CURRENT_YEAR - 1989 }, (_, i) => CURRENT_YEAR - i);

const SECTION_OPTIONS = [
  "Objective",
  "Very Short",
  "Short",
  "Long",
  "Case Study",
];

const DIFFICULTY_OPTIONS = [
  { value: "mixed", label: "Mixed" },
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];


interface GeneratedQuestion {
  _id: string;
  questionNumber: number;
  text: string;
  type: string;
  status: "pending" | "approved" | "rejected";
  options?: { text: string; isCorrect: boolean }[];
  correctAnswerText?: string;
  integerAnswer?: number;
  assertion?: string;
  reason?: string;
  assertionIsTrue?: boolean;
  reasonIsTrue?: boolean;
  reasonExplainsAssertion?: boolean;
  explanation?: string;
  difficulty?: string;
  confidence?: number;
  needsReview?: boolean;
  diagramUrl?: string;
  isPYQ?: boolean;
  pyqYear?: number;
  pyqExam?: string;
  pyqShift?: string;
}

type QuestionOption = { text: string; isCorrect: boolean };

interface AIToolsProps {
  onClose?: () => void;
}

// PDF and image generation run as a background job on the server: a scanned
// PDF is read page by page with OCR, which can take many minutes. The upload
// returns a job id at once and this page polls it. The id is also kept in the
// browser, so a reload mid-run (or mid-review) picks the same job up again.
const JOB_STORAGE_KEY = "aiGenerator.jobId";
const JOB_POLL_MS = 3000;

type GenerationJob = {
  jobId: string;
  status: "processing" | "completed" | "failed";
  stage: string;
  currentPage?: number;
  totalPages?: number;
  error?: { code: string; message: string; detail?: string };
  questions?: GeneratedQuestion[];
  previewExpired?: boolean;
};

function readStoredJob(): string | null {
  try {
    return window.localStorage.getItem(JOB_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeJob(jobId: string | null) {
  try {
    if (jobId) window.localStorage.setItem(JOB_STORAGE_KEY, jobId);
    else window.localStorage.removeItem(JOB_STORAGE_KEY);
  } catch {
    // Storage unavailable (private mode): the job still runs; only resume-after-reload is lost.
  }
}

function describeJobStage(job: GenerationJob): string {
  switch (job.stage) {
    case "queued":
      return "Waiting to start…";
    case "reading":
      return "Reading the file…";
    case "ocr":
      return job.currentPage && job.totalPages
        ? `Reading scanned page ${job.currentPage} of ${job.totalPages}…`
        : "Reading scanned pages…";
    case "generating":
      return "Writing questions…";
    // The job is persistent: it waits for free AI capacity (or retries a
    // provider hiccup) on the server and continues by itself.
    case "deferred":
      return "Waiting for free AI capacity — this continues automatically…";
    case "retrying":
      return "Retrying…";
    default:
      return "Generating Questions...";
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Why generation failed, kept on screen until the teacher dismisses it or
// generates again — a scan can fail after ten minutes, when nobody is watching
// a toast that disappears after four seconds.
type GenerationFailure = { message: string; code?: string; detail?: string };

const NEXT_STEP: Record<string, string> = {
  OCR_UNAVAILABLE: "Your file is fine — the text-recognition service is slow or down. Try again in a few minutes.",
  EMPTY_SOURCE: "Upload a sharper scan or photo, or a PDF whose text can be selected.",
  INTERRUPTED: "The server restarted while this was running. Upload the file again.",
  TIMED_OUT: "Try a shorter document, or split it into fewer pages.",
  GENERATION_FAILED: "The question-writing service failed. Try again later; if it keeps failing, tell your administrator.",
  TOO_MANY_JOBS: "Wait for one of your running generations to finish, then try again.",
  BUSY: "Try again in a few minutes.",
};

function failureFrom(err: unknown, fallback: string): GenerationFailure {
  const data = (err as { data?: { code?: unknown; error?: unknown } } | null)?.data;
  return {
    message: err instanceof Error && err.message ? err.message : fallback,
    code: typeof data?.code === "string" ? data.code : undefined,
    detail: typeof data?.error === "string" ? data.error : undefined,
  };
}

type SelectOption = { value: string; label: string };

function SelectMenu({
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  placeholder: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const selected = options.find((opt) => opt.value === value);

  return (
    <div ref={rootRef} className="relative" style={{ isolation: "isolate" }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white text-left flex items-center justify-between disabled:bg-gray-100 disabled:text-gray-500"
      >
        <span className={selected ? "text-gray-900" : "text-gray-500"}>
          {selected?.label || placeholder}
        </span>
        <ChevronDownIcon className="w-4 h-4 text-gray-500" />
      </button>

      {open && (
        <div className="absolute z-[200] mt-2 w-full min-w-max max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-xl">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`w-full px-4 py-2.5 text-left text-sm hover:bg-indigo-50 ${
                opt.value === value
                  ? "bg-indigo-50 text-indigo-700 font-medium"
                  : "text-gray-700"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const AIQuestionGenerator: React.FC<AIToolsProps> = ({ onClose }) => {
  const CLASS_OPTIONS = useClassValues(FALLBACK_CLASS_OPTIONS);
  const SUBJECT_OPTIONS = useSubjects(FALLBACK_SUBJECT_OPTIONS);
  // Form states
  const [subject, setSubject] = useState("");
  const [className, setClassName] = useState("");
  const [topic, setTopic] = useState("");
  const [board, setBoard] = useState("");
  const [chapter, setChapter] = useState("");
  const [section, setSection] = useState("");
  const [marks, setMarks] = useState("");
  const [questionCount] = useState("10");
  const [difficulty, setDifficulty] = useState("mixed");

  // Initialize metadata from localStorage on mount
  useEffect(() => {
    try {
      const savedMetadata = localStorage.getItem("aiquestion_metadata");
      if (savedMetadata) {
        const metadata = JSON.parse(savedMetadata);
        if (metadata.subject) setSubject(metadata.subject);
        if (metadata.className) setClassName(metadata.className);
        if (metadata.topic) setTopic(metadata.topic);
        if (metadata.board) setBoard(metadata.board);
        if (metadata.chapter) setChapter(metadata.chapter);
        if (metadata.section) setSection(metadata.section);
        if (metadata.marks) setMarks(metadata.marks);
        if (metadata.difficulty) setDifficulty(metadata.difficulty);
      }
    } catch {
      // Silent fail - localStorage might not be available
    }
  }, []);

  // Persist metadata to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(
        "aiquestion_metadata",
        JSON.stringify({
          subject,
          className,
          topic,
          board,
          chapter,
          section,
          marks,
          difficulty,
        })
      );
    } catch {
      // Silent fail
    }
  }, [subject, className, topic, board, chapter, section, marks, difficulty]);

  // Manual Add Questions (Text Input mode only, no AI)
  const [manualQuestionText, setManualQuestionText] = useState("");
  const [manualQuestionType, setManualQuestionType] = useState("mcq");
  const [manualOptions, setManualOptions] = useState<QuestionOption[]>([
    { text: "", isCorrect: false },
    { text: "", isCorrect: false },
    { text: "", isCorrect: false },
    { text: "", isCorrect: false },
  ]);
  const [manualCorrectAnswerText, setManualCorrectAnswerText] = useState("");
  const [manualAssertionText, setManualAssertionText] = useState("");
  const [manualReasonText, setManualReasonText] = useState("");
  const [manualArCode, setManualArCode] = useState<"a"|"b"|"c"|"d"|"">("");
  const [manualExplanation, setManualExplanation] = useState("");
  const [manualDiagramFile, setManualDiagramFile] = useState<File | null>(null);
  const [manualDiagramPreview, setManualDiagramPreview] = useState("");

  // Global PYQ default (Question Details section)
  const [isPYQ, setIsPYQ] = useState(false);
  const [pyqYear, setPyqYear] = useState<number|"">(CURRENT_YEAR);
  const [pyqExam, setPyqExam] = useState("");
  const [pyqShift, setPyqShift] = useState("");

  // Per-question PYQ override (Compose section) — syncs from global when global toggles
  const [manualIsPYQ, setManualIsPYQ] = useState(false);
  const [manualPyqYear, setManualPyqYear] = useState<number|"">(CURRENT_YEAR);
  const [manualPyqExam, setManualPyqExam] = useState("");
  const [manualPyqShift, setManualPyqShift] = useState("");
  const [manualQuestions, setManualQuestions] = useState<GeneratedQuestion[]>([]);
  const [uploadingDiagram, setUploadingDiagram] = useState(false);
  const [uploadingQuestionDiagramId, setUploadingQuestionDiagramId] =
    useState<string | null>(null);

  // File/Upload states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [inputMode, setInputMode] = useState<"file" | "camera" | "text">(
    "file"
  );

  // Processing states
  const [generating, setGenerating] = useState(false);
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [selectedQuestions, setSelectedQuestions] = useState<Set<string>>(
    new Set()
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  // Progress of a background generation job, shown on the Generate button.
  const [jobStage, setJobStage] = useState<string | null>(null);
  const [generationFailure, setGenerationFailure] = useState<GenerationFailure | null>(null);
  // Bumped to stop a poll loop (unmount, or a newer job taking over).
  const pollToken = useRef(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Drag & Drop handlers
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === "dragenter" || e.type === "dragover");
  }, []);

  const handleFileSelect = useCallback((file: File) => {
    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/bmp",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setError("Invalid file type. Only PDF and image files are allowed.");
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setError("File too large. Maximum size is 50MB.");
      return;
    }

    setSelectedFile(file);
    setError(null);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);

      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFileSelect(e.dataTransfer.files[0]);
      }
    },
    [handleFileSelect]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0]) {
        handleFileSelect(e.target.files[0]);
      }
    },
    [handleFileSelect]
  );

  const resetManualComposer = useCallback(() => {
    setManualQuestionText("");
    setManualQuestionType("mcq");
    setManualOptions([
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
    ]);
    setManualCorrectAnswerText("");
    setManualAssertionText("");
    setManualReasonText("");
    setManualArCode("");
    setManualExplanation("");
    setManualDiagramFile(null);
    setManualDiagramPreview("");
    // Keep PYQ synced to global defaults after each queue
    setManualIsPYQ(isPYQ);
    setManualPyqYear(isPYQ ? pyqYear : CURRENT_YEAR);
    setManualPyqExam(isPYQ ? pyqExam : "");
    setManualPyqShift(isPYQ ? pyqShift : "");
  }, [isPYQ, pyqYear, pyqExam, pyqShift]);

  // Reset all form data including localStorage
  const resetAllForm = useCallback(() => {
    if (confirm("Are you sure you want to reset all form data?")) {
      setSubject("");
      setClassName("");
      setTopic("");
      setBoard("");
      setChapter("");
      setSection("");
      setMarks("");
      setDifficulty("mixed");
      setManualQuestions([]);
      resetManualComposer();
      try {
        localStorage.removeItem("aiquestion_metadata");
      } catch {
        // Silent fail
      }
      setError(null);
      setSuccess(null);
    }
  }, [resetManualComposer]);

  const handleManualOptionTextChange = (index: number, value: string) => {
    setManualOptions((prev) =>
      prev.map((opt, i) => (i === index ? { ...opt, text: value } : opt))
    );
  };

  const handleManualOptionCorrect = (index: number) => {
    setManualOptions((prev) =>
      prev.map((opt, i) => ({ ...opt, isCorrect: i === index }))
    );
  };

  // Map question type to auto-selected section
  const getSectionForQuestionType = (type: string): string => {
    switch (type) {
      case "mcq":
      case "truefalse":
      case "assertionreason":
        return "Objective";
      case "fill":
      case "short":
      case "integer":
        return "Short";
      case "long":
        return "Long";
      default:
        return "Short";
    }
  };

  // Auto-select section when question type changes in manual mode
  useEffect(() => {
    if (inputMode === "text") {
      const autoSection = getSectionForQuestionType(manualQuestionType);
      setSection(autoSection);
    }
  }, [manualQuestionType, inputMode]);

  // Sync per-question PYQ from global toggle
  useEffect(() => {
    setManualIsPYQ(isPYQ);
    if (isPYQ) {
      setManualPyqYear(pyqYear);
      setManualPyqExam(pyqExam);
      setManualPyqShift(pyqShift);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPYQ]);

  const handleManualDiagramInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setManualDiagramFile(null);
      setManualDiagramPreview("");
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/bmp",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setError("Diagram must be an image (JPG, PNG, WEBP, GIF, BMP)");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Diagram too large. Maximum size is 10MB.");
      return;
    }

    setManualDiagramFile(file);
    setManualDiagramPreview(URL.createObjectURL(file));
    setError(null);
  };

  const uploadManualDiagram = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("image", file);

    const result = (await apiFetch("/uploads/image", {
      method: "POST",
      body: formData,
      headers: {},
    })) as { url?: string };

    if (!result?.url) {
      throw new Error("Failed to upload diagram image");
    }

    return result.url;
  };

  const updateManualQuestion = (
    id: string,
    updater: (q: GeneratedQuestion) => GeneratedQuestion
  ) => {
    setManualQuestions((prev) => prev.map((q) => (q._id === id ? updater(q) : q)));
  };

  const updateManualQuestionType = (id: string, type: string) => {
    updateManualQuestion(id, (q) => {
      if (type === "mcq") {
        return {
          ...q,
          type,
          options:
            q.options && q.options.length >= 2
              ? q.options
              : [
                  { text: "", isCorrect: false },
                  { text: "", isCorrect: false },
                  { text: "", isCorrect: false },
                  { text: "", isCorrect: false },
                ],
          correctAnswerText: "",
          integerAnswer: undefined,
        };
      }

      if (type === "truefalse") {
        return {
          ...q,
          type,
          options: [
            { text: "True", isCorrect: false },
            { text: "False", isCorrect: false },
          ],
          correctAnswerText: "",
          integerAnswer: undefined,
        };
      }

      return {
        ...q,
        type,
        options: undefined,
        correctAnswerText: "",
        integerAnswer: undefined,
      };
    });
  };

  const updateManualOption = (id: string, index: number, text: string) => {
    updateManualQuestion(id, (q) => {
      const options = q.options ? [...q.options] : [];
      while (options.length <= index) {
        options.push({ text: "", isCorrect: false });
      }
      options[index] = { ...options[index], text };
      return { ...q, options };
    });
  };

  const markManualOptionCorrect = (id: string, index: number) => {
    updateManualQuestion(id, (q) => {
      const options = (q.options || []).map((opt, i) => ({
        ...opt,
        isCorrect: i === index,
      }));
      return {
        ...q,
        options,
        correctAnswerText: options[index]?.text || "",
      };
    });
  };

  const attachDiagramToManualQuestion = async (id: string, file: File) => {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/bmp",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setError("Diagram must be an image (JPG, PNG, WEBP, GIF, BMP)");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Diagram too large. Maximum size is 10MB.");
      return;
    }

    try {
      setUploadingQuestionDiagramId(id);
      const diagramUrl = await uploadManualDiagram(file);
      updateManualQuestion(id, (q) => ({ ...q, diagramUrl }));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to upload diagram");
    } finally {
      setUploadingQuestionDiagramId(null);
    }
  };

  const validateManualDraft = (): string | null => {
    if (!manualQuestionText.trim()) return "Question text is required";

    if (manualQuestionType === "mcq") {
      const validOptions = manualOptions.filter((opt) => opt.text.trim());
      if (validOptions.length < 2) return "Please provide at least two options for MCQ";
      if (!manualOptions.some((opt) => opt.isCorrect && opt.text.trim())) return "Please mark one correct option for MCQ";
    }

    if (manualQuestionType === "truefalse" && !manualCorrectAnswerText)
      return "Please select True or False";

    if (manualQuestionType === "assertionreason") {
      if (!manualAssertionText.trim()) return "Assertion (A) text is required";
      if (!manualReasonText.trim()) return "Reason (R) text is required";
      if (!manualArCode) return "Please select the correct answer code (a/b/c/d)";
    }

    if (manualQuestionType === "integer") {
      if (!manualCorrectAnswerText.trim()) return "Integer answer is required";
      if (Number.isNaN(Number(manualCorrectAnswerText.trim()))) return "Integer answer must be a valid number";
    }

    if (!["mcq", "truefalse", "assertionreason", "integer"].includes(manualQuestionType) &&
        !manualCorrectAnswerText.trim()) {
      return "Please provide the correct answer";
    }

    return null;
  };

  const validateManualQuestionList = (): string | null => {
    if (manualQuestions.length === 0) {
      return "Please add at least one manual question";
    }

    if (manualQuestions.length > 10) {
      return "You can save up to 10 questions at a time";
    }

    for (let i = 0; i < manualQuestions.length; i++) {
      const q = manualQuestions[i];
      if (!q.text?.trim()) {
        return `Question ${i + 1} text is required`;
      }

      if (q.type === "mcq") {
        const opts = (q.options || []).filter((o) => o.text.trim());
        if (opts.length < 2) return `Question ${i + 1} needs at least 2 options`;
        if (!opts.some((o) => o.isCorrect)) {
          return `Question ${i + 1} must have one correct option`;
        }
      } else if (q.type === "truefalse") {
        if (!q.correctAnswerText || !["True", "False"].includes(q.correctAnswerText)) {
          return `Question ${i + 1} must have correct answer True or False`;
        }
      } else if (q.type === "integer") {
        if (q.correctAnswerText && Number.isNaN(Number(q.correctAnswerText))) {
          return `Question ${i + 1} integer answer must be numeric`;
        }
        if (q.integerAnswer === undefined && !q.correctAnswerText?.trim()) {
          return `Question ${i + 1} needs an integer answer`;
        }
      } else {
        if (!q.correctAnswerText?.trim()) {
          return `Question ${i + 1} needs a correct answer`;
        }
      }
    }

    return null;
  };

  const normalizeDifficultyForSave = (value?: string) => {
    if (!value) return "medium";
    const normalized = value.toLowerCase().trim();
    if (normalized === "mixed") return "medium";
    if (normalized === "easy" || normalized === "medium" || normalized === "hard") {
      return normalized;
    }
    return "medium";
  };

  const handleAddManualQuestion = useCallback(async () => {
    setError(null);
    setSuccess(null);

    if (manualQuestions.length >= 10) {
      setError("You can add up to 10 questions at a time before saving.");
      return;
    }

    const validationError = validateManualDraft();
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setUploadingDiagram(true);

      let diagramUrl: string | undefined;
      if (manualDiagramFile) {
        diagramUrl = await uploadManualDiagram(manualDiagramFile);
      }

      const normalizedOptions =
        manualQuestionType === "mcq"
          ? manualOptions.filter((opt) => opt.text.trim())
          : manualQuestionType === "truefalse"
          ? [
              { text: "True", isCorrect: manualCorrectAnswerText === "True" },
              {
                text: "False",
                isCorrect: manualCorrectAnswerText === "False",
              },
            ]
          : undefined;

      const questionId = `manual-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      // Build AR fields from code selection
      const arCodeMap: Record<string, { assertionIsTrue: boolean; reasonIsTrue: boolean; reasonExplainsAssertion: boolean }> = {
        a: { assertionIsTrue: true,  reasonIsTrue: true,  reasonExplainsAssertion: true  },
        b: { assertionIsTrue: true,  reasonIsTrue: true,  reasonExplainsAssertion: false },
        c: { assertionIsTrue: true,  reasonIsTrue: false, reasonExplainsAssertion: false },
        d: { assertionIsTrue: false, reasonIsTrue: true,  reasonExplainsAssertion: false },
      };
      const arFields = manualQuestionType === "assertionreason" && manualArCode
        ? arCodeMap[manualArCode] : {};

      const newQuestion: GeneratedQuestion = {
        _id: questionId,
        questionNumber: manualQuestions.length + 1,
        text: manualQuestionText.trim(),
        type: manualQuestionType,
        status: "approved",
        difficulty,
        options: manualQuestionType === "assertionreason" ? [
          { text: "(a) Both A and R true; R explains A",      isCorrect: manualArCode === "a" },
          { text: "(b) Both A and R true; R does NOT explain A", isCorrect: manualArCode === "b" },
          { text: "(c) A true, R false",                      isCorrect: manualArCode === "c" },
          { text: "(d) A false, R true",                      isCorrect: manualArCode === "d" },
        ] : normalizedOptions,
        correctAnswerText:
          manualQuestionType === "mcq"
            ? normalizedOptions?.find((opt) => opt.isCorrect)?.text
            : manualQuestionType === "assertionreason"
            ? `(${manualArCode})`
            : manualCorrectAnswerText.trim() || undefined,
        integerAnswer:
          manualQuestionType === "integer"
            ? Number(manualCorrectAnswerText.trim())
            : undefined,
        assertion: manualQuestionType === "assertionreason" ? manualAssertionText.trim() : undefined,
        reason:    manualQuestionType === "assertionreason" ? manualReasonText.trim()    : undefined,
        ...arFields,
        explanation: manualExplanation.trim() || undefined,
        diagramUrl,
        isPYQ: manualIsPYQ || undefined,
        pyqYear: manualIsPYQ && manualPyqYear ? Number(manualPyqYear) : undefined,
        pyqExam: manualIsPYQ && manualPyqExam ? manualPyqExam : undefined,
        pyqShift: manualIsPYQ && manualPyqShift ? manualPyqShift : undefined,
      };

      setManualQuestions((prev) => [...prev, newQuestion]);
      setSuccess("Question queued. Click Save Added Questions to persist to DB.");
      resetManualComposer();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add question");
    } finally {
      setUploadingDiagram(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualQuestionText, manualQuestionType, manualOptions, manualCorrectAnswerText,
      manualAssertionText, manualReasonText, manualArCode, manualExplanation,
      manualDiagramFile, manualQuestions, difficulty,
      manualIsPYQ, manualPyqYear, manualPyqExam, manualPyqShift,
      resetManualComposer]);

  const removeManualQuestion = (id: string) => {
    setManualQuestions((prev) =>
      prev
        .filter((q) => q._id !== id)
        .map((q, index) => ({ ...q, questionNumber: index + 1 }))
    );
  };

  // Validation
  const validateForm = (): boolean => {
    if (!subject.trim()) {
      setError("Subject is required");
      return false;
    }
    if (!className.trim()) {
      setError("Class is required");
      return false;
    }
    if (
      inputMode !== "text" &&
      (!questionCount || isNaN(Number(questionCount)) || Number(questionCount) < 1)
    ) {
      setError("Valid question count is required");
      return false;
    }
    if (inputMode === "text" && manualQuestions.length === 0) {
      setError("Please add at least one manual question");
      return false;
    }
    if (inputMode !== "text" && !selectedFile) {
      setError("Please select a file or switch to text input mode");
      return false;
    }
    return true;
  };

  // Follow a background generation job until it finishes, then open the
  // same review modal the synchronous response did.
  const pollJob = useCallback(async (jobId: string) => {
    const token = ++pollToken.current;
    const current = () => pollToken.current === token;
    setGenerating(true);
    setJobStage("Generating Questions...");
    try {
      while (current()) {
        let job: GenerationJob;
        try {
          const res = (await apiFetch(`/ai/ai-generate/jobs/${jobId}`)) as {
            data: GenerationJob;
          };
          job = res.data;
        } catch (err: unknown) {
          if (!current()) return;
          if ((err as { status?: number }).status === 404) {
            storeJob(null);
            setGenerationFailure({ message: "That generation is no longer available. Please generate again." });
            return;
          }
          // A dropped connection or a restarting server: keep following the
          // job — it reports itself as interrupted if it really stopped.
          await wait(JOB_POLL_MS * 2);
          continue;
        }
        if (!current()) return;

        if (job.status === "processing") {
          setJobStage(describeJobStage(job));
          await wait(JOB_POLL_MS);
          continue;
        }

        if (job.status === "failed") {
          storeJob(null);
          setGenerationFailure({
            message: job.error?.message || "Failed to generate questions",
            code: job.error?.code,
            detail: job.error?.detail,
          });
          return;
        }

        if (job.previewExpired) {
          storeJob(null);
          setGenerationFailure({ message: "These generated questions have expired. Please generate again." });
          return;
        }
        const generated = job.questions || [];
        setQuestions(generated);
        setSelectedQuestions(new Set(generated.map((q) => q._id)));
        setShowPreview(true);
        setSuccess(`Generated ${generated.length} questions successfully!`);
        return;
      }
    } finally {
      if (current()) {
        setGenerating(false);
        setJobStage(null);
      }
    }
  }, []);

  // Done with a job's questions (saved or closed): free them on the server.
  const discardJob = useCallback(() => {
    const jobId = readStoredJob();
    storeJob(null);
    if (jobId) {
      apiFetch(`/ai/ai-generate/jobs/${jobId}`, { method: "DELETE" }).catch(() => {
        // Already gone, or the server is unreachable — it expires on its own.
      });
    }
  }, []);

  // A job started before a reload (or on another visit) is picked up again.
  useEffect(() => {
    const jobId = readStoredJob();
    if (jobId) void pollJob(jobId);
    return () => {
      pollToken.current += 1;
    };
  }, [pollJob]);

  // Generate Questions
  const handleGenerate = async () => {
    setError(null);
    setSuccess(null);
    setGenerationFailure(null);

    if (!validateForm()) return;

    setGenerating(true);

    try {
      let endpoint = "";
      let formData: FormData | null = null;
      let jsonBody: Record<string, unknown> | null = null;

      const baseData = {
        subject: subject.trim(),
        class: className.trim(),
        topic: topic.trim() || undefined,
        board: board.trim() || undefined,
        chapter: chapter.trim() || undefined,
        section: section.trim() || undefined,
        marks: marks.trim() ? Number(marks) : undefined,
        count: Number(questionCount),
        difficulty,
      };

      if (inputMode === "text") {
        endpoint = "/ai/ai-generate/text";
        jsonBody = { ...baseData, text: "" };
      } else {
        const isPDF = selectedFile!.type === "application/pdf";
        endpoint = isPDF
          ? "/ai/ai-generate/pdf"
          : "/ai/ai-generate/image";

        formData = new FormData();
        formData.append("file", selectedFile!);
        Object.entries(baseData).forEach(([key, value]) => {
          if (value !== undefined) formData!.append(key, String(value));
        });
        // Run as a background job (202 + job id) instead of one long request.
        formData.append("async", "true");
        discardJob();
      }

      console.log(`[AI Tools] Generating questions via ${endpoint}...`);

      const result = (await apiFetch(endpoint, {
        method: "POST",
        ...(jsonBody
          ? { body: JSON.stringify(jsonBody) }
          : { body: formData, headers: {} }), // Let browser set multipart headers
      })) as {
        success: boolean;
        data?: { questions?: GeneratedQuestion[]; jobId?: string };
      };

      if (result.success && result.data?.jobId) {
        storeJob(result.data.jobId);
        await pollJob(result.data.jobId);
      } else if (result.success && result.data?.questions) {
        setQuestions(result.data.questions);
        setSelectedQuestions(new Set(result.data.questions.map((q) => q._id)));
        setShowPreview(true);
        setSuccess(
          `Generated ${result.data.questions.length} questions successfully!`
        );
      } else {
        throw new Error("Failed to generate questions");
      }
    } catch (err: unknown) {
      console.error("[AI Tools] Generation error:", err);
      setGenerationFailure(failureFrom(err, "Failed to generate questions"));
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveManualQuestions = async () => {
    setError(null);
    setSuccess(null);

    if (!validateForm()) return;

    const validationError = validateManualQuestionList();
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      const payload = manualQuestions.map((q) => ({
        text: q.text,
        type: q.type,
        subject: subject.trim(),
        topic: topic.trim() || undefined,
        class: className.trim(),
        board: board.trim() || undefined,
        chapter: chapter.trim() || undefined,
        section: section.trim() || undefined,
        marks: marks.trim() ? Number(marks) : undefined,
        difficulty: normalizeDifficultyForSave(q.difficulty ?? difficulty),
        source: "Manual",
        options: q.options,
        correctAnswerText:
          q.type === "mcq"
            ? q.options?.find((opt) => opt.isCorrect)?.text || ""
            : q.correctAnswerText,
        integerAnswer:
          q.type === "integer"
            ? q.integerAnswer ?? Number(q.correctAnswerText)
            : q.integerAnswer,
        assertion: q.assertion,
        reason: q.reason,
        assertionIsTrue: q.assertionIsTrue,
        reasonIsTrue: q.reasonIsTrue,
        reasonExplainsAssertion: q.reasonExplainsAssertion,
        explanation: q.explanation,
        diagramUrl: q.diagramUrl,
        isPYQ: q.isPYQ ?? false,
        pyqYear: q.pyqYear,
        pyqExam: q.pyqExam,
        pyqShift: q.pyqShift,
      }));

      const result = (await apiFetch("/ai/save-questions", {
        method: "POST",
        body: JSON.stringify({ questions: payload }),
      })) as { success: boolean; data?: { saved: number; skipped: number } };

      const saved = result?.data?.saved ?? payload.length;
      const skipped = result?.data?.skipped ?? 0;

      setSuccess(
        `✅ Saved ${saved} questions to question bank! ${
          skipped > 0 ? `(${skipped} skipped)` : ""
        }`
      );

      setManualQuestions([]);
      resetManualComposer();
    } catch (err: unknown) {
      console.error("[Add Questions] Save error:", err);
      setError(err instanceof Error ? err.message : "Failed to save questions");
    }
  };

  // Save Selected Questions
  const handleSaveSelected = async (
    overrides?: Record<string, Partial<GeneratedQuestion>>
  ) => {
    setError(null);
    setSuccess(null);

    const selected = questions.filter((q) => selectedQuestions.has(q._id));

    if (selected.length === 0) {
      setError("No questions selected");
      return;
    }

    try {
      const payload = selected.map((q) => ({
        text: overrides?.[q._id]?.text ?? q.text,
        type: overrides?.[q._id]?.type ?? q.type,
        subject: subject.trim(),
        topic: topic.trim() || undefined,
        class: className.trim(),
        board: board.trim() || undefined,
        chapter: chapter.trim() || undefined,
        section: section.trim() || undefined,
        marks: marks.trim() ? Number(marks) : undefined,
        difficulty: normalizeDifficultyForSave(
          overrides?.[q._id]?.difficulty ?? q.difficulty ?? difficulty
        ),
        source: "Smart Import",
        options: overrides?.[q._id]?.options ?? q.options,
        correctAnswerText:
          overrides?.[q._id]?.correctAnswerText ?? q.correctAnswerText,
        integerAnswer: q.integerAnswer,
        assertion: q.assertion,
        reason: q.reason,
        diagramUrl: overrides?.[q._id]?.diagramUrl ?? undefined,
      }));

      const result = (await apiFetch("/ai/save-questions", {
        method: "POST",
        body: JSON.stringify({ questions: payload }),
      })) as { success: boolean; data?: { saved: number; skipped: number } };

      const saved = result?.data?.saved ?? payload.length;
      const skipped = result?.data?.skipped ?? 0;

      setSuccess(
        `✅ Saved ${saved} questions to question bank! ${
          skipped > 0 ? `(${skipped} skipped)` : ""
        }`
      );
      setShowPreview(false);
      discardJob();

      // Reset form
      setQuestions([]);
      setSelectedQuestions(new Set());
      setSelectedFile(null);
    } catch (err: unknown) {
      console.error("[AI Tools] Save error:", err);
      setError(err instanceof Error ? err.message : "Failed to save questions");
    }
  };

  // Toggle selection
  const toggleSelect = (id: string) => {
    setSelectedQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () =>
    setSelectedQuestions(new Set(questions.map((q) => q._id)));
  const deselectAll = () => setSelectedQuestions(new Set());

  useEffect(() => {
    if (!error && !success) return;
    const timer = setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [error, success]);

  // Ctrl+Enter to queue the current question when in text mode
  useEffect(() => {
    if (inputMode !== "text") return;
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void handleAddManualQuestion();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [inputMode, handleAddManualQuestion]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl shadow-lg p-8 mb-6"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <div className="p-3 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl">
                <SparklesIcon className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">
                  Add Questions
                </h1>
                <p className="text-gray-600 mt-1">
                  Add teacher-authored questions with diagrams and marked
                  correct answers
                </p>
              </div>
            </div>
            {onClose && (
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <XMarkIcon className="w-6 h-6 text-gray-500" />
              </button>
            )}
          </div>

        </motion.div>

        {/* Popup Toast Messages */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              className="fixed top-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-md p-4 bg-red-50 border border-red-200 rounded-xl shadow-xl flex items-start space-x-3"
            >
              <ExclamationTriangleIcon className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-800 font-semibold">Error</p>
                <p className="text-sm text-red-700">{error}</p>
              </div>
              <button
                onClick={() => setError(null)}
                className="text-red-400 hover:text-red-600"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </motion.div>
          )}

          {success && (
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              className="fixed top-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-md p-4 bg-green-50 border border-green-200 rounded-xl shadow-xl flex items-start space-x-3"
            >
              <CheckCircleIcon className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-green-800 font-semibold">Success</p>
                <p className="text-sm text-green-700">{success}</p>
              </div>
              <button
                onClick={() => setSuccess(null)}
                className="text-green-400 hover:text-green-600"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input Mode Selector */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl shadow-lg p-4 sm:p-6 mb-4 sm:mb-6"
        >
          <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-3 sm:mb-4">
            Choose Input Method
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 sm:gap-4">
            <button
              onClick={() => {
                setInputMode("file");
              }}
              className={`p-4 sm:p-6 rounded-xl border-2 transition-all ${
                inputMode === "file"
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <DocumentArrowUpIcon
                className={`w-6 sm:w-8 h-6 sm:h-8 mx-auto mb-2 ${
                  inputMode === "file" ? "text-indigo-600" : "text-gray-400"
                }`}
              />
              <p className="font-medium text-sm sm:text-base text-gray-900">Upload File</p>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">PDF or Image</p>
            </button>

            <button
              onClick={() => {
                setInputMode("camera");
                setSelectedFile(null);
              }}
              className={`p-4 sm:p-6 rounded-xl border-2 transition-all ${
                inputMode === "camera"
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <CameraIcon
                className={`w-6 sm:w-8 h-6 sm:h-8 mx-auto mb-2 ${
                  inputMode === "camera" ? "text-indigo-600" : "text-gray-400"
                }`}
              />
              <p className="font-medium text-sm sm:text-base text-gray-900">Camera</p>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">Take Photo</p>
            </button>

            <button
              onClick={() => {
                setInputMode("text");
                setSelectedFile(null);
              }}
              className={`p-4 sm:p-6 rounded-xl border-2 transition-all ${
                inputMode === "text"
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <DocumentTextIcon
                className={`w-6 sm:w-8 h-6 sm:h-8 mx-auto mb-2 ${
                  inputMode === "text" ? "text-indigo-600" : "text-gray-400"
                }`}
              />
              <p className="font-medium text-sm sm:text-base text-gray-900">Text Input</p>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                Manual Entry
              </p>
            </button>
          </div>
        </motion.div>

        {/* File Upload or Text Input */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white rounded-2xl shadow-lg p-4 sm:p-6 mb-4 sm:mb-6"
        >
          {inputMode === "text" ? (
            <div className="space-y-6 sm:space-y-8">
              {/* Question Composer Section */}
              <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-6 sm:p-8 rounded-xl border border-indigo-200">
                <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-6">
                  Compose Question
                </h3>
                
                {/* Question Text with Equation Editor */}
                <div className="mb-6">
                  <EquationEditor
                    value={manualQuestionText}
                    onChange={setManualQuestionText}
                    label="Question Text (with math support)"
                    placeholder="Enter your question. Use toolbar for math symbols..."
                    showPreview={true}
                  />
                </div>

                {/* Question Type Selector */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Question Type
                    </label>
                    <SelectMenu
                      value={manualQuestionType}
                      onChange={setManualQuestionType}
                      placeholder="Select question type"
                      options={[
                        { value: "mcq", label: "MCQ" },
                        { value: "truefalse", label: "True / False" },
                        { value: "fill", label: "Fill in the Blank" },
                        { value: "short", label: "Short Answer" },
                        { value: "long", label: "Long Answer" },
                        { value: "integer", label: "Integer" },
                        { value: "assertionreason", label: "Assertion-Reason" },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Attach Diagram (Optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleManualDiagramInput}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg bg-white cursor-pointer file:cursor-pointer"
                    />
                    {manualDiagramFile && (
                      <p className="text-xs text-green-600 font-medium mt-2">
                        ✓ {manualDiagramFile.name} selected
                      </p>
                    )}
                  </div>
                </div>

                {/* Diagram Preview */}
                {manualDiagramPreview && (
                  <div className="mb-6 p-4 bg-white rounded-lg border-2 border-indigo-200">
                    <p className="text-xs font-semibold text-gray-600 mb-3">Diagram Preview</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={manualDiagramPreview}
                      alt="Diagram preview"
                      className="max-h-64 rounded-lg object-contain mx-auto"
                    />
                  </div>
                )}

                {/* Answer Section - Conditional based on Question Type */}
                {manualQuestionType === "mcq" && (
                  <div className="bg-white p-6 rounded-lg border-2 border-amber-200">
                    <label className="block text-sm font-semibold text-gray-700 mb-4">
                      MCQ Options & Correct Answer
                    </label>
                  <div className="space-y-4">
                    {manualOptions.map((option, index) => (
                      <div
                        key={index}
                        className={`p-4 rounded-lg border-2 transition-all ${
                          option.isCorrect
                            ? "border-green-400 bg-green-50"
                            : "border-gray-200 bg-white hover:border-gray-300"
                        }`}
                      >
                        <div className="flex items-start gap-3 mb-2">
                          <input
                            type="radio"
                            name="manual-correct-option"
                            checked={option.isCorrect}
                            onChange={() => handleManualOptionCorrect(index)}
                            className="h-5 w-5 text-indigo-600 mt-1 cursor-pointer"
                          />
                          <span className="text-sm font-semibold text-gray-600 bg-gray-100 px-3 py-1 rounded-full">
                            Option {index + 1}
                          </span>
                          {option.isCorrect && (
                            <span className="text-xs font-bold text-green-600 bg-green-100 px-2 py-1 rounded">
                              ✓ Correct
                            </span>
                          )}
                        </div>
                        <EquationEditor
                          value={option.text}
                          onChange={(value) =>
                            handleManualOptionTextChange(index, value)
                          }
                          label=""
                          placeholder={`Enter option ${index + 1}...`}
                          showPreview={false}
                          showHelp={false}
                          rows={2}
                        />
                        {!!option.text?.trim() && (
                          <div className="mt-2 p-2 bg-gray-50 rounded border border-gray-200">
                            <p className="text-xs text-gray-500 mb-1">Preview</p>
                            <MathText text={option.text} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* True / False */}
              {manualQuestionType === "truefalse" && (
                <div className="bg-white p-6 rounded-lg border-2 border-blue-200">
                  <label className="block text-sm font-semibold text-gray-700 mb-4">Select Correct Answer</label>
                  <div className="grid grid-cols-2 gap-4">
                    {[{ value: "True", icon: "✓", sel: "border-green-500 bg-green-50 text-green-700", idle: "border-gray-200 bg-white text-gray-600 hover:border-green-300" },
                      { value: "False", icon: "✗", sel: "border-red-500 bg-red-50 text-red-700", idle: "border-gray-200 bg-white text-gray-600 hover:border-red-300" }
                    ].map((opt) => (
                      <button key={opt.value} type="button"
                        onClick={() => setManualCorrectAnswerText(opt.value)}
                        className={`p-4 rounded-lg border-2 font-semibold transition-all ${manualCorrectAnswerText === opt.value ? opt.sel : opt.idle}`}
                      >
                        <span className="text-2xl block mb-2">{opt.icon}</span>{opt.value}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Integer type */}
              {manualQuestionType === "integer" && (
                <div className="bg-white p-6 rounded-lg border-2 border-emerald-200">
                  <label className="block text-sm font-semibold text-gray-700 mb-3">
                    Integer Answer <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={manualCorrectAnswerText}
                    onChange={(e) => setManualCorrectAnswerText(e.target.value)}
                    placeholder="e.g. 42"
                    className="w-40 px-4 py-3 text-2xl font-bold text-center border-2 border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-400 focus:border-emerald-400 bg-emerald-50"
                  />
                  <p className="text-xs text-gray-500 mt-2">Enter a non-negative integer (JEE-style: 0–9999)</p>
                </div>
              )}

              {/* Assertion-Reason */}
              {manualQuestionType === "assertionreason" && (
                <div className="bg-white p-6 rounded-lg border-2 border-violet-200 space-y-4">
                  <h4 className="text-sm font-bold text-gray-800">Assertion &amp; Reason</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Assertion (A) <span className="text-red-500">*</span></label>
                      <textarea
                        value={manualAssertionText}
                        onChange={(e) => setManualAssertionText(e.target.value)}
                        rows={3}
                        placeholder="Enter assertion statement..."
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-violet-400 focus:border-violet-400 resize-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Reason (R) <span className="text-red-500">*</span></label>
                      <textarea
                        value={manualReasonText}
                        onChange={(e) => setManualReasonText(e.target.value)}
                        rows={3}
                        placeholder="Enter reason statement..."
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-violet-400 focus:border-violet-400 resize-none"
                      />
                    </div>
                  </div>

                  {/* 4 standard CBSE codes */}
                  <div className="bg-violet-50 border border-violet-200 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-bold text-violet-700 uppercase tracking-wide mb-3">
                      Select Correct Answer Code <span className="text-red-500">*</span>
                    </p>
                    {([
                      { code: "a" as const, label: "Both A and R are true; R is the correct explanation of A" },
                      { code: "b" as const, label: "Both A and R are true; but R is NOT the correct explanation of A" },
                      { code: "c" as const, label: "A is true, R is false" },
                      { code: "d" as const, label: "A is false, R is true" },
                    ]).map((opt) => (
                      <label key={opt.code}
                        className={`flex items-start gap-3 p-3 rounded-lg cursor-pointer border-2 transition-all ${
                          manualArCode === opt.code ? "border-violet-500 bg-white shadow-sm" : "border-transparent hover:bg-violet-100/60"
                        }`}
                      >
                        <input type="radio" name="ar-code-compose" value={opt.code}
                          checked={manualArCode === opt.code}
                          onChange={() => {
                            setManualArCode(opt.code);
                            setManualCorrectAnswerText(`(${opt.code})`);
                          }}
                          className="mt-0.5 accent-violet-600 w-4 h-4"
                        />
                        <span className="text-sm text-gray-800">
                          <span className="font-bold">({opt.code})</span> {opt.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Generic correct answer (fill / short / long / subjective) */}
              {!["mcq", "truefalse", "assertionreason", "integer"].includes(manualQuestionType) && (
                <div className="bg-white p-6 rounded-lg border-2 border-purple-200">
                  <label className="block text-sm font-semibold text-gray-700 mb-4">
                    Correct Answer <span className="text-red-500">*</span>
                    {manualQuestionType === "fill" && <span className="ml-2 text-xs font-normal text-gray-400">(the exact word/phrase in the blank)</span>}
                    {manualQuestionType === "short" && <span className="ml-2 text-xs font-normal text-gray-400">(concise — 1-3 lines)</span>}
                    {manualQuestionType === "long" && <span className="ml-2 text-xs font-normal text-gray-400">(detailed — 4+ lines)</span>}
                  </label>
                  <EquationEditor
                    value={manualCorrectAnswerText}
                    onChange={setManualCorrectAnswerText}
                    label=""
                    placeholder="Enter the correct answer..."
                    showPreview={false}
                    showHelp={false}
                    rows={manualQuestionType === "long" ? 5 : 2}
                  />
                  {!!manualCorrectAnswerText.trim() && (
                    <div className="mt-3 p-3 bg-gray-50 rounded border border-gray-200">
                      <p className="text-xs text-gray-500 mb-2">Preview</p>
                      <MathText text={manualCorrectAnswerText} />
                    </div>
                  )}
                </div>
              )}

              {/* Optional explanation — for all types */}
              <div className="bg-white p-4 rounded-lg border border-gray-200">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Explanation <span className="text-xs font-normal text-gray-400">(optional)</span>
                </label>
                <EquationEditor
                  value={manualExplanation}
                  onChange={setManualExplanation}
                  label=""
                  placeholder="Why is this the correct answer? (helps students learn)"
                  showPreview={false}
                  showHelp={false}
                  rows={2}
                />
              </div>

              {/* Per-question PYQ fields */}
              <div className="border border-amber-200 rounded-xl overflow-visible">
                <label className="flex items-center gap-3 px-4 py-3 bg-amber-50 cursor-pointer select-none rounded-t-xl">
                  <input
                    type="checkbox"
                    checked={manualIsPYQ}
                    onChange={(e) => {
                      setManualIsPYQ(e.target.checked);
                      if (e.target.checked && !manualPyqYear) setManualPyqYear(CURRENT_YEAR);
                    }}
                    className="w-4 h-4 accent-amber-600 rounded"
                  />
                  <span className="text-sm font-semibold text-amber-800">⭐ This question is a Previous Year Question</span>
                  {!manualIsPYQ && isPYQ && (
                    <span className="ml-auto text-xs text-amber-600 italic">Global PYQ mode is ON — override per question here</span>
                  )}
                </label>
                {manualIsPYQ && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-4 py-4 bg-white border-t border-amber-100 rounded-b-xl">
                    <div>
                      <label className="block text-xs font-bold text-gray-600 uppercase tracking-wide mb-1.5">Exam</label>
                      <SelectMenu
                        value={manualPyqExam}
                        onChange={setManualPyqExam}
                        placeholder="Select Exam"
                        options={PYQ_EXAMS.map((e) => ({ value: e, label: e }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-600 uppercase tracking-wide mb-1.5">Year <span className="text-amber-600 font-bold">← set per question</span></label>
                      <SelectMenu
                        value={manualPyqYear ? String(manualPyqYear) : ""}
                        onChange={(v) => setManualPyqYear(v ? Number(v) : "")}
                        placeholder="Select Year"
                        options={PYQ_YEARS.map((y) => ({ value: String(y), label: String(y) }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-600 uppercase tracking-wide mb-1.5">Shift / Paper</label>
                      <SelectMenu
                        value={manualPyqShift}
                        onChange={setManualPyqShift}
                        placeholder="Any / Single"
                        options={PYQ_SHIFTS.map((s) => ({ value: s, label: s }))}
                      />
                    </div>
                  </div>
                )}
              </div>
              </div>

              {/* Action Buttons */}
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 sm:p-6 rounded-lg border-2 border-blue-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-between">
                <div className="flex-1 flex gap-2 flex-wrap sm:flex-nowrap items-center">
                  <button
                    type="button"
                    onClick={handleAddManualQuestion}
                    disabled={uploadingDiagram}
                    className="flex-1 sm:flex-none px-6 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm sm:text-base disabled:bg-gray-400 shadow-md transition-all hover:shadow-lg"
                  >
                    {uploadingDiagram ? "⏳ Uploading..." : "✓ Queue Question"}
                  </button>
                  <span className="hidden sm:inline text-xs text-gray-400 font-medium">Ctrl+Enter</span>
                  {isPYQ && (
                    <span className="text-xs px-2.5 py-1 bg-amber-100 text-amber-700 border border-amber-300 rounded-full font-semibold">
                      ⭐ PYQ {pyqExam && `· ${pyqExam}`}{pyqYear && ` · ${pyqYear}`}
                    </span>
                  )}
                </div>
                <div className="text-center sm:text-right">
                  <p className="text-sm font-bold text-gray-700">Questions Added</p>
                  <p className="text-2xl font-bold text-indigo-600">
                    {manualQuestions.length}<span className="text-gray-500 text-lg">/10</span>
                  </p>
                </div>
              </div>

              {manualQuestions.length > 0 && (
                <div className="border border-gray-200 rounded-xl p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">
                    Questions Ready to Save ({manualQuestions.length})
                  </h3>
                  <div className="space-y-3 max-h-72 overflow-auto pr-1">
                    {manualQuestions.map((q, index) => (
                      <div
                        key={q._id}
                        className="border border-gray-200 rounded-lg p-3 bg-gray-50"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 space-y-3">
                            <p className="text-sm font-semibold text-gray-900">
                              Q{index + 1}
                            </p>
                            <textarea
                              value={q.text}
                              onChange={(e) =>
                                updateManualQuestion(q._id, (x) => ({
                                  ...x,
                                  text: e.target.value,
                                }))
                              }
                              rows={3}
                              placeholder={`Enter question ${index + 1}`}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                            />
                            {!!q.text?.trim() && (
                              <div className="p-2 bg-white rounded border border-gray-200">
                                <p className="text-[11px] text-gray-500 mb-1">Math Preview</p>
                                <MathText text={q.text} />
                              </div>
                            )}

                            <SelectMenu
                              value={q.type}
                              onChange={(value) => updateManualQuestionType(q._id, value)}
                              placeholder="Select type"
                              options={[
                                { value: "mcq", label: "MCQ" },
                                { value: "truefalse", label: "True / False" },
                                { value: "fill", label: "Fill in the Blank" },
                                { value: "short", label: "Short Answer" },
                                { value: "long", label: "Long Answer" },
                                { value: "integer", label: "Integer" },
                                { value: "assertionreason", label: "Assertion-Reason" },
                              ]}
                            />

                            {q.type === "mcq" && (
                              <div className="space-y-2">
                                {(q.options || [
                                  { text: "", isCorrect: false },
                                  { text: "", isCorrect: false },
                                  { text: "", isCorrect: false },
                                  { text: "", isCorrect: false },
                                ]).slice(0, 4).map((opt, optIndex) => (
                                  <div key={optIndex} className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="radio"
                                        checked={!!opt.isCorrect}
                                        onChange={() =>
                                          markManualOptionCorrect(q._id, optIndex)
                                        }
                                        name={`manual-correct-${q._id}`}
                                        className="h-4 w-4 text-indigo-600"
                                      />
                                      <div className="flex-1">
                                        <EquationEditor
                                          value={opt.text}
                                          onChange={(value) =>
                                            updateManualOption(q._id, optIndex, value)
                                          }
                                          label=""
                                          placeholder={`Option ${optIndex + 1}`}
                                          showPreview={false}
                                          showHelp={false}
                                          rows={2}
                                        />
                                      </div>
                                    </div>
                                    {!!opt.text?.trim() && (
                                      <div className="ml-6 text-xs text-gray-600">
                                        <MathText text={opt.text} inline />
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {q.type === "truefalse" && (
                              <SelectMenu
                                value={q.correctAnswerText || ""}
                                onChange={(value) =>
                                  updateManualQuestion(q._id, (x) => ({
                                    ...x,
                                    correctAnswerText: value,
                                    options: [
                                      {
                                        text: "True",
                                        isCorrect: value === "True",
                                      },
                                      {
                                        text: "False",
                                        isCorrect: value === "False",
                                      },
                                    ],
                                  }))
                                }
                                placeholder="Select correct answer"
                                options={[
                                  { value: "True", label: "True" },
                                  { value: "False", label: "False" },
                                ]}
                              />
                            )}

                            {q.type !== "mcq" && q.type !== "truefalse" && (
                              <EquationEditor
                                value={q.correctAnswerText || ""}
                                onChange={(value) =>
                                  updateManualQuestion(q._id, (x) => ({
                                    ...x,
                                    correctAnswerText: value,
                                    integerAnswer:
                                      x.type === "integer" &&
                                      !Number.isNaN(Number(value))
                                        ? Number(value)
                                        : x.integerAnswer,
                                  }))
                                }
                                label=""
                                placeholder="Enter correct answer"
                                showPreview={false}
                                showHelp={false}
                                rows={2}
                              />
                            )}

                            <div className="space-y-2">
                              <label className="block text-xs font-medium text-gray-600">
                                Diagram (optional)
                              </label>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    void attachDiagramToManualQuestion(
                                      q._id,
                                      file
                                    );
                                  }
                                }}
                                className="w-full text-sm"
                              />
                              {uploadingQuestionDiagramId === q._id && (
                                <p className="text-xs text-indigo-600">Uploading diagram...</p>
                              )}
                              {q.diagramUrl && (
                                <>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={q.diagramUrl}
                                    alt="Question diagram"
                                    className="max-h-40 rounded border border-gray-200"
                                  />
                                </>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeManualQuestion(q._id)}
                            className="text-red-600 hover:text-red-700 text-sm font-medium"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {inputMode === "camera" ? "Capture Image" : "Upload File"}
              </label>

              {inputMode === "camera" ? (
                <div>
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    className="w-full py-12 border-2 border-dashed border-gray-300 rounded-xl hover:border-indigo-500 transition-colors flex flex-col items-center justify-center space-y-3"
                  >
                    <CameraIcon className="w-12 h-12 text-gray-400" />
                    <span className="text-gray-600 font-medium">
                      {selectedFile ? selectedFile.name : "Take Photo"}
                    </span>
                  </button>
                </div>
              ) : (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                  <div
                    onDragEnter={handleDrag}
                    onDragLeave={handleDrag}
                    onDragOver={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                      dragActive
                        ? "border-indigo-500 bg-indigo-50"
                        : "border-gray-300 hover:border-gray-400"
                    }`}
                  >
                    {selectedFile ? (
                      <div className="flex items-center justify-center space-x-3">
                        {selectedFile.type === "application/pdf" ? (
                          <DocumentTextIcon className="w-8 h-8 text-red-500" />
                        ) : (
                          <PhotoIcon className="w-8 h-8 text-blue-500" />
                        )}
                        <div className="text-left">
                          <p className="font-medium text-gray-900">
                            {selectedFile.name}
                          </p>
                          <p className="text-sm text-gray-500">
                            {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                          </p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFile(null);
                          }}
                          className="p-2 hover:bg-gray-100 rounded-lg"
                        >
                          <XMarkIcon className="w-5 h-5 text-gray-500" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <DocumentArrowUpIcon className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                        <p className="text-gray-600 font-medium mb-2">
                          Click to upload or drag and drop
                        </p>
                        <p className="text-sm text-gray-500">
                          PDF or Image (up to 50MB)
                        </p>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Metadata Form */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white rounded-2xl shadow-lg p-6 mb-6"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h2 className="text-lg sm:text-xl font-semibold text-gray-900">
              Question Details
            </h2>
            <button
              type="button"
              onClick={resetAllForm}
              className="px-3 py-1 text-xs sm:text-sm bg-red-50 hover:bg-red-100 text-red-600 rounded-lg border border-red-200 transition-colors"
            >
              Reset Form
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {/* Subject - Required */}
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Subject *
              </label>
              <SelectMenu
                value={subject}
                onChange={setSubject}
                placeholder="Select Subject"
                options={SUBJECT_OPTIONS.map((s) => ({ value: s, label: s }))}
              />
            </div>

            {/* Class - Required */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Class *
              </label>
              <SelectMenu
                value={className}
                onChange={setClassName}
                placeholder="Select Class"
                options={CLASS_OPTIONS.map((c) => ({
                  value: c,
                  label: `Class ${c}`,
                }))}
              />
            </div>

            {/* Topic - Hidden for Scholarships */}
            {board !== "Scholarships" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Topic
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Quadratic Equations"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            {/* Board */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Board
              </label>
              <SelectMenu
                value={board}
                onChange={setBoard}
                placeholder="Select Board"
                options={BOARD_OPTIONS.map((b) => ({ value: b, label: b }))}
              />
            </div>

            {/* Chapter - Hidden for Scholarships */}
            {board !== "Scholarships" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Chapter
                </label>
                <input
                  type="text"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  placeholder="e.g., Algebra"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            {/* Section */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Section {inputMode === "text" && <span className="text-xs text-indigo-600">(Auto-selected)</span>}
              </label>
              <SelectMenu
                value={section}
                onChange={setSection}
                placeholder="Select Section"
                options={SECTION_OPTIONS.map((s) => ({ value: s, label: s }))}
                disabled={inputMode === "text"}
              />
            </div>

            {/* Marks */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Marks per Question
              </label>
              <input
                type="number"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                placeholder="e.g., 5"
                min="1"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Difficulty */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Difficulty
              </label>
              <SelectMenu
                value={difficulty}
                onChange={setDifficulty}
                placeholder="Select Difficulty"
                options={DIFFICULTY_OPTIONS.map((d) => ({
                  value: d.value,
                  label: d.label,
                }))}
              />
            </div>

            {/* PYQ toggle — spans full row */}
            <div className="sm:col-span-2 lg:col-span-3 border border-amber-200 rounded-xl overflow-hidden">
              <label className="flex items-center gap-3 px-4 py-3 bg-amber-50 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPYQ}
                  onChange={(e) => {
                    setIsPYQ(e.target.checked);
                    if (e.target.checked && !pyqYear) setPyqYear(CURRENT_YEAR);
                  }}
                  className="w-4 h-4 accent-amber-600 rounded"
                />
                <span className="text-sm font-semibold text-amber-800">⭐ These are Previous Year Questions (PYQ)</span>
              </label>
              {isPYQ && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-4 py-4 bg-white border-t border-amber-100">
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wide mb-1.5">Exam</label>
                    <SelectMenu
                      value={pyqExam}
                      onChange={setPyqExam}
                      placeholder="Select Exam"
                      options={PYQ_EXAMS.map((e) => ({ value: e, label: e }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wide mb-1.5">Year</label>
                    <SelectMenu
                      value={pyqYear ? String(pyqYear) : ""}
                      onChange={(v) => setPyqYear(v ? Number(v) : "")}
                      placeholder="Select Year"
                      options={PYQ_YEARS.map((y) => ({ value: String(y), label: String(y) }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wide mb-1.5">Shift / Paper</label>
                    <SelectMenu
                      value={pyqShift}
                      onChange={setPyqShift}
                      placeholder="Any / Single"
                      options={PYQ_SHIFTS.map((s) => ({ value: s, label: s }))}
                    />
                  </div>
                </div>
              )}
            </div>

          </div>
        </motion.div>

        {/* Generate Button */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="flex justify-center px-4 sm:px-0"
        >
          <button
            onClick={inputMode === "text" ? handleSaveManualQuestions : handleGenerate}
            disabled={generating || uploadingDiagram}
            className={`w-full sm:w-auto px-6 sm:px-8 py-3 sm:py-4 rounded-xl font-semibold text-sm sm:text-base text-white shadow-lg transition-all transform hover:scale-105 ${
              generating || uploadingDiagram
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700"
            }`}
          >
            {generating ? (
              <span className="flex items-center space-x-3">
                <ArrowPathIcon className="w-5 h-5 animate-spin" />
                <span data-testid="ai-generate-progress">{jobStage || "Generating Questions..."}</span>
              </span>
            ) : uploadingDiagram ? (
              <span className="flex items-center space-x-3">
                <ArrowPathIcon className="w-5 h-5 animate-spin" />
                <span>Uploading Diagram...</span>
              </span>
            ) : (
              <span className="flex items-center space-x-3">
                {inputMode === "text" ? (
                  <CheckCircleIcon className="w-5 h-5" />
                ) : (
                  <SparklesIcon className="w-5 h-5" />
                )}
                <span>
                  {inputMode === "text"
                    ? "Save Added Questions"
                    : "Generate Questions"}
                </span>
              </span>
            )}
          </button>
        </motion.div>
        {generationFailure && !generating && (
          <div
            role="alert"
            data-testid="ai-generate-failure"
            className="mx-auto mt-4 flex max-w-2xl items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4"
          >
            <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-600" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-red-900">No questions were generated</p>
              <p className="mt-1 text-red-800">{generationFailure.message}</p>
              {generationFailure.code && NEXT_STEP[generationFailure.code] && (
                <p className="mt-1 text-red-700">{NEXT_STEP[generationFailure.code]}</p>
              )}
              {generationFailure.detail && (
                <p className="mt-2 break-words font-mono text-xs text-red-600/80">Details: {generationFailure.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setGenerationFailure(null)}
              aria-label="Dismiss"
              className="rounded p-1 text-red-500 hover:bg-red-100 hover:text-red-700"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        )}
        {generating && jobStage && (
          <p className="mt-3 px-4 text-center text-sm text-gray-500">
            Scanned files can take several minutes. This runs on the server, so you can leave this
            page and come back — it picks up where it left off.
          </p>
        )}
      </div>

      {/* Preview Modal - Reuse Smart Import's Preview Modal */}
      {showPreview && (
        <SmartImportPreviewModal
          isOpen={showPreview}
          onClose={() => {
            setShowPreview(false);
            discardJob();
          }}
          questions={questions}
          selectedIds={selectedQuestions}
          onToggleSelect={toggleSelect}
          onSelectAll={selectAll}
          onDeselectAll={deselectAll}
          onSaveSelected={handleSaveSelected}
        />
      )}
    </div>
  );
};

export default AIQuestionGenerator;
