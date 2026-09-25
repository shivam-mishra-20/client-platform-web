"use client";

import React from "react";
import SetPasswordForm from "@/components/SetPasswordForm";

export default function AcceptInvitePage() {
  return (
    <React.Suspense fallback={null}>
      <SetPasswordForm mode="invite" />
    </React.Suspense>
  );
}
