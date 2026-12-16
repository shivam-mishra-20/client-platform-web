"use client";

import { useState } from "react";
import AdminQuestionBank from "@/components/admin/AdminQuestionBank";
import TeacherQuestionBank from "./TeacherQuestionBank";

type View = "class" | "older";

/**
 * The teacher's Question Bank tab.
 *
 * The default view is the class-wise bank — the one the exam builder's picker,
 * the AI generator and Smart Import all read and write — so a question a
 * teacher adds or edits here is one they can put in an exam. The older
 * general bank stays reachable, read-and-move only, so nothing written before
 * is lost.
 */
export default function TeacherBankTab() {
  const [view, setView] = useState<View>("class");

  const tab = (key: View, label: string) => (
    <button
      type="button"
      onClick={() => setView(key)}
      aria-pressed={view === key}
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
        view === key ? "bg-primary text-white" : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {tab("class", "Class question bank")}
        {tab("older", "Older questions")}
      </div>
      {view === "class" ? (
        <>
          <p className="text-sm text-gray-600">
            Exams are built from this bank — every question here can be picked in the exam builder for its class.
          </p>
          <AdminQuestionBank />
        </>
      ) : (
        <TeacherQuestionBank legacy />
      )}
    </div>
  );
}
