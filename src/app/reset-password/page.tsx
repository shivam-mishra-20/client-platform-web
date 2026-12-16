"use client";

import React from "react";
import SetPasswordForm from "@/components/SetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={null}>
      <SetPasswordForm mode="reset" />
    </React.Suspense>
  );
}
