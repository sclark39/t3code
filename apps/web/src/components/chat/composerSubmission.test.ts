import { PROVIDER_SEND_TURN_MAX_INPUT_CHARS } from "@t3tools/contracts/chatAttachment";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  isBlankComposerSubmission,
  isComposerSubmissionBlocked,
  submitComposerDraft,
} from "./composerSubmission";

describe("submitComposerDraft", () => {
  it("keeps an oversized draft editable and sends a corrected follow-up", () => {
    let draft = "x".repeat(PROVIDER_SEND_TURN_MAX_INPUT_CHARS + 1);
    let validationMessage: string | null = null;
    const dispatchedDrafts: string[] = [];
    const preventDefault = vi.fn();

    const submit = () => {
      const result = submitComposerDraft({
        prompt: draft,
        submissionTarget: "provider-turn",
        event: { preventDefault },
        onSend: () => {
          dispatchedDrafts.push(draft);
        },
      });
      validationMessage = result.validationMessage;
    };

    submit();

    expect(dispatchedDrafts).toEqual([]);
    expect(draft).toHaveLength(PROVIDER_SEND_TURN_MAX_INPUT_CHARS + 1);
    expect(validationMessage).toBe(
      "Prompt is 1 character over the 120,000-character limit. Shorten or split it before sending.",
    );
    expect(preventDefault).toHaveBeenCalledOnce();

    draft = "Corrected prompt";
    submit();

    expect(dispatchedDrafts).toEqual(["Corrected prompt"]);
    expect(validationMessage).toBeNull();
  });

  it("does not finish submission when the send boundary rejects composed provider input", () => {
    const preventDefault = vi.fn();

    const result = submitComposerDraft({
      prompt: "Sendable raw draft",
      submissionTarget: "provider-turn",
      event: { preventDefault },
      onSend: () => false,
    });

    expect(result).toEqual({ validationMessage: null, didDispatch: false });
    expect(preventDefault).toHaveBeenCalledOnce();
  });
});

describe("isComposerSubmissionBlocked", () => {
  const sendBlocked = {
    noProviderAvailable: true,
    sendDisabledReason: "Messages loading",
    attachmentBlockReason: null,
    environmentUnavailable: false,
  };

  // regression: #9318
  it("lets a pending answer through while provider-turn sends are blocked", () => {
    expect(
      isComposerSubmissionBlocked({ ...sendBlocked, submissionTarget: "pending-user-input" }),
    ).toBe(false);
    expect(isComposerSubmissionBlocked({ ...sendBlocked, submissionTarget: "provider-turn" })).toBe(
      true,
    );
  });
});

describe("isBlankComposerSubmission", () => {
  const blank = {
    prompt: "  \n",
    hasSendableContent: false,
    answeringPendingUserInput: false,
    editingQueuedMessage: false,
  };

  it("treats whitespace-only text with no attachments as blank", () => {
    expect(isBlankComposerSubmission(blank)).toBe(true);
  });

  it("is not blank when the draft has text or attached context", () => {
    expect(isBlankComposerSubmission({ ...blank, prompt: "Ship it" })).toBe(false);
    expect(isBlankComposerSubmission({ ...blank, hasSendableContent: true })).toBe(false);
  });

  it("leaves pending-question answers and queued-message edits alone", () => {
    expect(isBlankComposerSubmission({ ...blank, answeringPendingUserInput: true })).toBe(false);
    expect(isBlankComposerSubmission({ ...blank, editingQueuedMessage: true })).toBe(false);
  });
});
