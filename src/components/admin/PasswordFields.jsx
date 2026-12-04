"use client";

import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { PASSWORD_MIN_LENGTH, passwordProblem } from "@/lib/password-policy";

const RULES = [
  { label: `At least ${PASSWORD_MIN_LENGTH} characters`, test: (p) => p.length >= PASSWORD_MIN_LENGTH },
  {
    label: "Three of: lowercase, uppercase, number, symbol",
    test: (p) => [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(p)).length >= 3
  }
];

export function usePasswordFields(email = "") {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  return {
    password,
    confirm,
    setPassword,
    setConfirm,
    reset() {
      setPassword("");
      setConfirm("");
    },
    problem() {
      const issue = passwordProblem(password, email);
      if (issue) return issue;
      if (password !== confirm) return "The two passwords don't match.";
      return "";
    }
  };
}

export function PasswordFields({ password, confirm, setPassword, setConfirm, disabled, label = "New password", idPrefix = "pw" }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <div className="adm-field">
        <label htmlFor={`${idPrefix}-new`}>{label}</label>
        <div className="adm-input-wrap">
          <input
            id={`${idPrefix}-new`}
            className="adm-input"
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={disabled}
            required
            maxLength={128}
          />
          <button
            type="button"
            className="adm-icon-btn adm-input-addon"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </button>
        </div>
        <ul className="adm-rules">
          {RULES.map((rule) => (
            <li key={rule.label} className={rule.test(password) ? "is-met" : ""}>
              <Check aria-hidden /> {rule.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="adm-field">
        <label htmlFor={`${idPrefix}-confirm`}>Confirm password</label>
        <input
          id={`${idPrefix}-confirm`}
          className="adm-input"
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          disabled={disabled}
          required
          maxLength={128}
        />
      </div>
    </>
  );
}
