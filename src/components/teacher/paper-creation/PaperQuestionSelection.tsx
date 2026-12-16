"use client";
import React, { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  Circle,
  Loader2,
  Search,
  ChevronDown,
  ChevronUp,
  X,
} from "lucide-react";
import { PaperFormData } from "../CreatePaperFlow";
import { Card } from "../../ui/card";
import { apiFetch } from "../../../lib/api";
import { MathText } from "../../ui/MathText";

interface PaperQuestionSelectionProps {
  formData: PaperFormData;
  updateFormData: (data: Partial<PaperFormData>) => void;
}

interface Question {
  _id: string;
  text: string;
  type: string;
  subject?: string;
  chapter?: string;
  topic?: string;
  difficulty?: string;
  tags?: {
    subject?: string;
    topic?: string;
    difficulty?: string;
  };
  options?: Array<{ text: string; isCorrect?: boolean }>;
  explanation?: string;
  diagramUrl?: string;
}

interface Topic {
  subject: string;
  topic: string;
  chapter?: string;
  board?: string;
  count: number;
}

interface Section {
  title: string;
  marksPerQuestion: number;
  instructions?: string;
  questionTypeKey?:
    | "objective"
    | "very_short"
    | "short"
    | "long"
    | "case_study";
  selectedQuestions: Question[];
  types?: string[]; // optional legacy filter support
}

// Blueprint-driven sections (A–E) per requirement
const BLUEPRINT_SECTIONS: Omit<Section, "selectedQuestions">[] = [
  {
    title: "Section A: Objective Type",
    marksPerQuestion: 1,
    questionTypeKey: "objective",
    instructions: "Multiple choice, fill in the blanks, true/false",
  },
  {
    title: "Section B: Very Short Answer Type",
    marksPerQuestion: 2,
    questionTypeKey: "very_short",
    instructions: "Answer in one or two sentences",
  },
  {
    title: "Section C: Short Answer Type",
    marksPerQuestion: 3,
    questionTypeKey: "short",
    instructions: "Answer in about 50–70 words",
  },
  {
    title: "Section D: Long Answer Type",
    marksPerQuestion: 5,
    questionTypeKey: "long",
    instructions: "Answer in 100–120 words or with derivation/diagram",
  },
  {
    title: "Section E: Application / HOTS / Case Study",
    marksPerQuestion: 6,
    questionTypeKey: "case_study",
    instructions: "Based on comprehension, data, or real-life scenarios",
  },
];

export default function PaperQuestionSelection({
  formData,
  updateFormData,
}: PaperQuestionSelectionProps) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedSections, setExpandedSections] = useState<Set<number>>(
    new Set([0])
  );
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<string>("");
  const [loadingTopics, setLoadingTopics] = useState(false);

  // Initialize sections using blueprint if not already done
  useEffect(() => {
    if (formData.sections.length === 0) {
      const initialSections = BLUEPRINT_SECTIONS.map((s) => ({
        ...s,
        selectedQuestions: [],
      }));
      updateFormData({ sections: initialSections });
    }
  }, [formData.sections.length, updateFormData]);

  // Compute blueprint question_type key from DB fields
  function computeQuestionTypeKey(q: Question): Section["questionTypeKey"] {
    const secRaw = (q as unknown as { section?: unknown }).section;
    const sec = typeof secRaw === "string" ? secRaw.toLowerCase() : "";
    const t = (q.type || "").toLowerCase();
    // Prefer explicit section label if present
    if (sec.includes("objective")) return "objective";
    if (sec.includes("very short")) return "very_short";
    if (sec.includes("short")) return "short";
    if (sec.includes("long")) return "long";
    if (
      sec.includes("case") ||
      sec.includes("hots") ||
      sec.includes("application")
    )
      return "case_study";

    // Fallback by underlying type. The shared bank's types: mcq,
    // multi_select (one or more correct), integer (numerical), short, long.
    if (
      ["mcq", "multi_select", "mcq-multi", "msq", "truefalse", "fill", "integer", "numerical", "assertionreason"].includes(t)
    )
      return "objective";
    if (t === "long" || t === "long_answer") return "long";
    if (t === "case_study" || t === "case" || t === "case-study")
      return "case_study";
    // Short answers worth 1–2 marks are the one-line / two-sentence kind.
    const marks = Number((q as unknown as { marks?: unknown }).marks);
    if ((t === "short" || t === "short_answer") && Number.isFinite(marks) && marks > 0 && marks <= 2)
      return "very_short";
    // Default
    return "short";
  }

  function isSelectedAnywhere(questionId: string) {
    return formData.sections.some((s) =>
      s.selectedQuestions.some((q) => q._id === questionId)
    );
  }

  function removeIfSelected(questionId: string) {
    if (!isSelectedAnywhere(questionId)) return;
    const newSections = formData.sections.map((s) => ({
      ...s,
      selectedQuestions: s.selectedQuestions.filter(
        (q) => q._id !== questionId
      ),
    }));
    updateFormData({ sections: newSections });
  }

  function toggleQuestionAuto(question: Question) {
    const already = isSelectedAnywhere(question._id);
    const key = computeQuestionTypeKey(question);
    const idx = formData.sections.findIndex((s) => s.questionTypeKey === key);
    if (idx === -1) return; // no matching section

    if (already) {
      removeIfSelected(question._id);
    } else {
      const newSections = formData.sections.map((s, i) =>
        i === idx
          ? { ...s, selectedQuestions: [...s.selectedQuestions, question] }
          : s
      );
      updateFormData({ sections: newSections });
    }
  }

  // Load available topics based on selected chapters
  const loadTopics = useCallback(async () => {
    if (!formData.className || formData.selectedChapters.length === 0) {
      setTopics([]);
      setSelectedTopic(""); // Clear selected topic when no chapters
      return;
    }

    setLoadingTopics(true);
    try {
      // Fetch topics for all selected chapters
      const allTopics: Topic[] = [];

      for (const chapter of formData.selectedChapters) {
        // withShared: the institute's topics plus the shared question bank's.
        const params = new URLSearchParams({
          subject: formData.subject,
          class: formData.className,
          withShared: "1",
        });

        if (formData.board) {
          params.append("board", formData.board);
        }

        const response = (await apiFetch(
          `/exams/questions/topics?${params.toString()}`
        )) as Topic[];

        // Filter to only topics from this specific chapter
        const chapterTopics = response.filter((t) => t.chapter === chapter);
        allTopics.push(...chapterTopics);
      }

      // Remove duplicate topics (in case a topic appears in multiple chapters)
      const uniqueTopics = Array.from(
        new Map(allTopics.map((t) => [t.topic, t])).values()
      );

      setTopics(uniqueTopics);

      // Clear selected topic if it's not in the new topics list
      if (
        selectedTopic &&
        !uniqueTopics.find((t) => t.topic === selectedTopic)
      ) {
        setSelectedTopic("");
      }
    } catch (error) {
      console.error("Error loading topics:", error);
      setTopics([]);
      setSelectedTopic("");
    } finally {
      setLoadingTopics(false);
    }
  }, [
    formData.subject,
    formData.className,
    formData.board,
    formData.selectedChapters,
    selectedTopic,
  ]);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      // Require class for per-class collections
      if (!formData.className || !formData.className.trim()) {
        setQuestions([]);
        setLoading(false);
        return;
      }
      // If multiple chapters selected, fetch questions for all chapters
      if (formData.selectedChapters.length === 0) {
        setQuestions([]);
        setLoading(false);
        return;
      }

      // Fetch questions for all selected chapters in parallel
      const chapterPromises = formData.selectedChapters.map(async (chapter) => {
        const params = new URLSearchParams({
          subject: formData.subject,
          chapter: chapter,
          // No limit = fetch all questions; withShared: the institute's own
          // questions plus the shared question bank (with its diagrams).
          withShared: "1",
        });

        // Add class and board filters if available
        if (formData.className) {
          params.set("class", formData.className);
        }

        if (formData.board) {
          params.set("board", formData.board);
        }

        const response = (await apiFetch(
          `/exams/questions/for-paper?${params}`
        )) as { items?: Question[]; questions?: Question[] };

        return response.items || response.questions || [];
      });

      const results = await Promise.all(chapterPromises);
      const allQuestions: Question[] = [];
      results.forEach(list => {
        if (Array.isArray(list)) {
          allQuestions.push(...list);
        }
      });

      // Remove duplicates by ID
      const uniqueQuestions = Array.from(
        new Map(allQuestions.map((q) => [q._id, q])).values()
      );

      setQuestions(uniqueQuestions);
    } catch (error) {
      console.error("Error loading questions:", error);
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [
    formData.subject,
    formData.className,
    formData.board,
    formData.selectedChapters,
  ]);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const toggleSection = (index: number) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedSections(newExpanded);
  };

  // Global filter for the master list
  const getGlobalFilteredQuestions = () => {
    return questions.filter((q) => {
      // Get topic from either top-level or tags (for backward compatibility)
      const questionTopic = q.topic || q.tags?.topic;
      const questionChapter = q.chapter;

      const searchMatch =
        searchQuery === "" ||
        q.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (questionTopic &&
          questionTopic.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (questionChapter &&
          questionChapter.toLowerCase().includes(searchQuery.toLowerCase()));

      // Apply topic filter if a specific topic is selected
      const topicMatch =
        selectedTopic === "" || questionTopic === selectedTopic;

      return searchMatch && topicMatch;
    });
  };

  const isQuestionSelected = (questionId: string, sectionIndex: number) => {
    return formData.sections[sectionIndex]?.selectedQuestions.some(
      (q) => q._id === questionId
    );
  };

  const toggleQuestionSelection = (
    question: Question,
    sectionIndex: number
  ) => {
    const section = formData.sections[sectionIndex];
    const isSelected = section.selectedQuestions.some(
      (q) => q._id === question._id
    );

    const newSections = [...formData.sections];
    if (isSelected) {
      newSections[sectionIndex] = {
        ...section,
        selectedQuestions: section.selectedQuestions.filter(
          (q) => q._id !== question._id
        ),
      };
    } else {
      newSections[sectionIndex] = {
        ...section,
        selectedQuestions: [...section.selectedQuestions, question],
      };
    }

    updateFormData({ sections: newSections });
  };

  const getFilteredQuestions = (sectionIndex: number) => {
    const section = formData.sections[sectionIndex];
    if (!section) return [];

    return questions.filter((q) => {
      const key = computeQuestionTypeKey(q);
      const inSection = section.questionTypeKey
        ? key === section.questionTypeKey
        : !section.types ||
          (section.types?.length ?? 0) === 0 ||
          section.types?.includes(q.type);

      // Get topic from either top-level or tags (for backward compatibility)
      const questionTopic = q.topic || q.tags?.topic;
      const questionChapter = q.chapter;

      const searchMatch =
        searchQuery === "" ||
        q.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (questionTopic &&
          questionTopic.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (questionChapter &&
          questionChapter.toLowerCase().includes(searchQuery.toLowerCase()));

      // Apply topic filter if a specific topic is selected
      const topicMatch =
        selectedTopic === "" || questionTopic === selectedTopic;

      return inSection && searchMatch && topicMatch;
    });
  };

  function sectionLabelForQuestion(q: Question) {
    const key = computeQuestionTypeKey(q);
    const sec = formData.sections.find((s) => s.questionTypeKey === key);
    return sec?.title || "Section";
  }

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      mcq: "Multiple Choice",
      truefalse: "True/False",
      short: "Short Answer",
      long: "Long Answer",
      fill: "Fill in the Blank",
    };
    return labels[type] || type;
  };

  const calculateTotalMarks = () => {
    return formData.sections.reduce((total, section) => {
      return (
        total + section.selectedQuestions.length * section.marksPerQuestion
      );
    }, 0);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
        <span className="ml-3 text-gray-600 dark:text-gray-400">
          Loading questions...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h2 className="text-xl font-bold text-emerald-900 mb-1">
          Select Questions
        </h2>
        <p className="text-sm text-gray-600">
          Choose questions and we’ll auto-place them into the correct sections.
        </p>
      </motion.div>

      {/* Summary Bar */}
      <Card className="p-3 md:p-4 bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-200">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-4 md:gap-6">
            <div>
              <p className="text-xs text-gray-600">Questions</p>
              <p className="text-xl md:text-2xl font-bold text-emerald-600">
                {formData.sections.reduce(
                  (sum, s) => sum + s.selectedQuestions.length,
                  0
                )}
              </p>
            </div>
            <div className="h-8 md:h-10 w-px bg-emerald-300" />
            <div>
              <p className="text-xs text-gray-600">Total Marks</p>
              <p className="text-xl md:text-2xl font-bold text-green-600">
                {calculateTotalMarks()}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-gray-500">
              Selected across all sections
            </p>
          </div>
        </div>
      </Card>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2 md:gap-3">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-emerald-400 w-4 h-4 md:w-5 md:h-5" />
          <input
            type="text"
            placeholder="Search questions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 md:pl-10 pr-3 md:pr-4 py-2 md:py-2.5 text-sm border-2 border-emerald-200 rounded-lg md:rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white text-gray-800 placeholder:text-gray-400 transition-all"
          />
        </div>

        {/* Topic Filter */}
        <div className="relative sm:w-48 md:w-56">
          <select
            value={selectedTopic}
            onChange={(e) => setSelectedTopic(e.target.value)}
            disabled={loadingTopics || topics.length === 0}
            className="w-full px-3 md:px-4 py-2 md:py-2.5 text-sm border-2 border-emerald-200 rounded-lg md:rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white text-gray-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed appearance-none pr-8"
          >
            <option value="">All Topics</option>
            {topics.map((t) => (
              <option key={`${t.subject}-${t.topic}`} value={t.topic}>
                {t.topic} ({t.count})
              </option>
            ))}
          </select>
          <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
          {selectedTopic && (
            <button
              onClick={() => setSelectedTopic("")}
              className="absolute right-8 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              title="Clear filter"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Master list - auto placement */}
      <Card className="overflow-hidden border-2 border-emerald-300 shadow-md">
        <div className="bg-gradient-to-r from-emerald-600 to-green-600 p-2.5 md:p-4 text-white">
          <h3 className="text-base md:text-lg font-bold">All Questions</h3>
          <p className="text-xs text-emerald-50 mt-1">
            Tap to add — questions auto-place into the correct section
          </p>
        </div>
        <div className="p-2 md:p-3 space-y-2 md:space-y-3 max-h-[60vh] overflow-y-auto bg-gray-50">
          {getGlobalFilteredQuestions().map((q) => {
            const selected = isSelectedAnywhere(q._id);
            const dest = sectionLabelForQuestion(q);
            return (
              <motion.div
                key={q._id}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-white rounded-lg md:rounded-xl border-2 shadow-sm overflow-hidden transition-all cursor-pointer hover:shadow-md ${
                  selected ? "border-emerald-500" : "border-gray-200"
                }`}
                onClick={() => toggleQuestionAuto(q)}
              >
                <div className="p-2.5 md:p-3">
                  <div className="flex items-start gap-2 md:gap-3">
                    <div className="flex-shrink-0 mt-0.5 md:mt-1">
                      {selected ? (
                        <CheckCircle2 className="w-5 h-5 md:w-6 md:h-6 text-emerald-600" />
                      ) : (
                        <Circle className="w-5 h-5 md:w-6 md:h-6 text-gray-300" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm md:text-base leading-relaxed text-gray-800">
                        <MathText text={q.text} />
                      </div>

                      {/* Show options for objective questions */}
                      {q.options && q.options.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {q.options.map((opt, idx) => (
                            <div
                              key={idx}
                              className={`text-xs md:text-sm px-2 py-1 rounded ${
                                opt.isCorrect
                                  ? "bg-green-50 text-green-700 font-medium"
                                  : "bg-gray-50 text-gray-600"
                              }`}
                            >
                              <span className="font-semibold mr-1">
                                {String.fromCharCode(65 + idx)}.
                              </span>
                              <MathText text={opt.text} />
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 md:gap-2 mt-2 md:mt-3 flex-wrap">
                        <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-emerald-100 text-emerald-700 rounded-full font-medium">
                          → {dest}
                        </span>
                        <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-blue-50 text-blue-700 rounded-full">
                          {getTypeLabel(q.type)}
                        </span>
                        {(q.topic || q.tags?.topic) && (
                          <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-gray-100 text-gray-600 rounded-full">
                            {q.topic || q.tags?.topic}
                          </span>
                        )}
                        {(q.difficulty || q.tags?.difficulty) && (
                          <span
                            className={`text-xs px-2 py-0.5 md:px-2.5 md:py-1 rounded-full ${
                              (q.difficulty || q.tags?.difficulty) === "easy"
                                ? "bg-green-50 text-green-700"
                                : (q.difficulty || q.tags?.difficulty) ===
                                  "medium"
                                ? "bg-yellow-50 text-yellow-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {q.difficulty || q.tags?.difficulty}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
          {getGlobalFilteredQuestions().length === 0 && (
            <div className="text-center py-12">
              <p className="text-gray-500">No questions match your filters</p>
            </div>
          )}
        </div>
      </Card>

      {/* Sections */}
      <div className="space-y-2 md:space-y-3">
        {formData.sections.map((section, sectionIndex) => {
          const filteredQuestions = getFilteredQuestions(sectionIndex);
          const isExpanded = expandedSections.has(sectionIndex);

          return (
            <Card
              key={sectionIndex}
              className="overflow-hidden border-2 border-emerald-300 shadow-md"
            >
              {/* Section Header */}
              <div
                onClick={() => toggleSection(sectionIndex)}
                className="p-2.5 md:p-4 bg-gradient-to-r from-emerald-600 to-green-600 cursor-pointer hover:from-emerald-700 hover:to-green-700 transition-colors text-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base md:text-lg font-bold">
                      {section.title}
                    </h3>
                    <p className="text-xs text-emerald-50 mt-1 line-clamp-2">
                      {section.instructions}
                    </p>
                    <div className="flex items-center gap-1.5 md:gap-3 mt-2 md:mt-3 flex-wrap">
                      <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-white/20 backdrop-blur-sm rounded-full font-semibold">
                        ✓ {section.selectedQuestions.length}
                      </span>
                      <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-white/20 backdrop-blur-sm rounded-full">
                        {filteredQuestions.length} available
                      </span>
                      <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-white/20 backdrop-blur-sm rounded-full font-semibold">
                        {section.marksPerQuestion}m
                      </span>
                    </div>
                  </div>
                  <div className="flex-shrink-0">
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 md:w-6 md:h-6" />
                    ) : (
                      <ChevronDown className="w-5 h-5 md:w-6 md:h-6" />
                    )}
                  </div>
                </div>
              </div>

              {/* Section Content */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden"
                  >
                    <div className="p-2 md:p-3 space-y-2 md:space-y-3 max-h-[60vh] overflow-y-auto bg-gray-50">
                      {filteredQuestions.length === 0 ? (
                        <div className="text-center py-8 md:py-12">
                          <p className="text-sm text-gray-500">
                            No questions available for this section
                          </p>
                        </div>
                      ) : (
                        filteredQuestions.map((question) => {
                          const isSelected = isQuestionSelected(
                            question._id,
                            sectionIndex
                          );

                          return (
                            <motion.div
                              key={question._id}
                              initial={{ opacity: 0, y: 5 }}
                              animate={{ opacity: 1, y: 0 }}
                              className={`bg-white rounded-lg md:rounded-xl border-2 shadow-sm overflow-hidden transition-all cursor-pointer hover:shadow-md ${
                                isSelected
                                  ? "border-emerald-500"
                                  : "border-gray-200"
                              }`}
                              onClick={() =>
                                toggleQuestionSelection(question, sectionIndex)
                              }
                            >
                              <div className="p-2.5 md:p-3">
                                <div className="flex items-start gap-2 md:gap-3">
                                  <div className="flex-shrink-0 mt-0.5 md:mt-1">
                                    {isSelected ? (
                                      <CheckCircle2 className="w-5 h-5 md:w-6 md:h-6 text-emerald-600" />
                                    ) : (
                                      <Circle className="w-5 h-5 md:w-6 md:h-6 text-gray-300" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-sm md:text-base leading-relaxed text-gray-800">
                                      <MathText text={question.text} />
                                    </div>

                                    {/* Show options for objective questions */}
                                    {question.options &&
                                      question.options.length > 0 && (
                                        <div className="mt-2 space-y-1">
                                          {question.options.map((opt, idx) => (
                                            <div
                                              key={idx}
                                              className={`text-xs md:text-sm px-2 py-1 rounded ${
                                                opt.isCorrect
                                                  ? "bg-green-50 text-green-700 font-medium"
                                                  : "bg-gray-50 text-gray-600"
                                              }`}
                                            >
                                              <span className="font-semibold mr-1">
                                                {String.fromCharCode(65 + idx)}.
                                              </span>
                                              <MathText text={opt.text} />
                                            </div>
                                          ))}
                                        </div>
                                      )}

                                    <div className="flex items-center gap-1.5 md:gap-2 mt-2 md:mt-3 flex-wrap">
                                      <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-blue-50 text-blue-700 rounded-full">
                                        {getTypeLabel(question.type)}
                                      </span>
                                      {(question.topic ||
                                        question.tags?.topic) && (
                                        <span className="text-xs px-2 py-0.5 md:px-2.5 md:py-1 bg-gray-100 text-gray-600 rounded-full">
                                          {question.topic ||
                                            question.tags?.topic}
                                        </span>
                                      )}
                                      {(question.difficulty ||
                                        question.tags?.difficulty) && (
                                        <span
                                          className={`text-xs px-2 py-0.5 md:px-2.5 md:py-1 rounded-full ${
                                            (question.difficulty ||
                                              question.tags?.difficulty) ===
                                            "easy"
                                              ? "bg-green-50 text-green-700"
                                              : (question.difficulty ||
                                                  question.tags?.difficulty) ===
                                                "medium"
                                              ? "bg-yellow-50 text-yellow-700"
                                              : "bg-red-50 text-red-700"
                                          }`}
                                        >
                                          {question.difficulty ||
                                            question.tags?.difficulty}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          );
        })}
      </div>

      {/* Info Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-2.5 md:p-3.5 bg-emerald-50 border-2 border-emerald-200 rounded-lg md:rounded-xl"
      >
        <p className="text-xs text-emerald-800">
          <strong className="font-semibold">Tip:</strong> Use filters to narrow
          down questions by topic. Click sections to expand and select
          questions. Options are shown for objective questions.
        </p>
      </motion.div>
    </div>
  );
}
