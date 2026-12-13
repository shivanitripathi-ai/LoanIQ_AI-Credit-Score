'use server';

/**
 * @fileOverview An explainability layer that turns the multi-agent credit
 * decision into a plain-language, audit-friendly rationale.
 *
 * - explainCreditDecision - Generates a human-readable explanation of a credit decision.
 * - ExplainCreditDecisionInput - The input type for the explainCreditDecision function.
 * - ExplainCreditDecisionOutput - The return type for the explainCreditDecision function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const DecisionEnum = z.enum(['Approved', 'Pending', 'Denied']);

const ExplainCreditDecisionInputSchema = z.object({
  loanAmount: z.string().describe('Requested loan amount in USD, as entered by the applicant.'),
  loanTermMonths: z.string().describe('Requested loan term in months.'),
  smartScore: z.number().int().min(300).max(850).describe('The SmartScore produced by the scoring pipeline (300-850).'),
  interestRate: z.number().describe('The simulated annual interest rate (%) offered by the pipeline.'),
  decision: DecisionEnum.describe('The final decision produced by the agent pipeline.'),
  policyName: z.string().describe('Name of the credit policy version applied by the decision agents.'),
  policyVersion: z.string().describe('Version of the credit policy applied.'),
});
export type ExplainCreditDecisionInput = z.infer<
  typeof ExplainCreditDecisionInputSchema
>;

const ImpactEnum = z.enum(['Positive', 'Negative', 'Neutral']);

const ExplainCreditDecisionOutputSchema = z.object({
  summary: z
    .string()
    .describe('A 2-3 sentence plain-language summary of why the pipeline reached this decision. Reference the score band, policy thresholds and offered rate without inventing new facts.'),
  keyFactors: z
    .array(
      z.object({
        factor: z.string().describe('Short name of the decision factor (e.g. Credit Score Band, Debt-to-Income, Loan Term).'),
        impact: ImpactEnum.describe('Whether this factor pushed the decision in a positive, negative or neutral direction.'),
        detail: z.string().describe('One sentence explaining this factor for a non-expert applicant.'),
      })
    )
    .max(5)
    .describe('The 3-5 most decisive factors behind the decision.'),
  suggestedActions: z
    .array(z.string())
    .max(4)
    .describe('Up to 4 concrete, realistic steps the applicant could take to improve future decisions. Empty for strong approvals.'),
  disclaimer: z
    .string()
    .describe('A short, fixed-style disclaimer that this is an educational explanation of a simulated decision, not financial advice or a real lending decision.'),
});
export type ExplainCreditDecisionOutput = z.infer<
  typeof ExplainCreditDecisionOutputSchema
>;

export async function explainCreditDecision(
  input: ExplainCreditDecisionInput
): Promise<ExplainCreditDecisionOutput> {
  return explainCreditDecisionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'explainCreditDecisionPrompt',
  input: {schema: ExplainCreditDecisionInputSchema},
  output: {schema: ExplainCreditDecisionOutputSchema},
  prompt: `You are the explainability layer of an agentic AI credit-scoring platform (CreditIntel.AI).
Your job is to translate the output of a multi-agent credit decision pipeline into clear,
plain language for a non-expert applicant, in a style suitable for regulated lending audits.

You MUST only use the facts provided below. Never invent applicant data, never contradict
the decision, and never present this as a real lending decision.

Decision context:
- Requested loan amount: \${{{loanAmount}}}
- Requested loan term: {{{loanTermMonths}}} months
- SmartScore (300-850): {{{smartScore}}}
- Simulated annual interest rate offered: {{{interestRate}}}%
- Final decision: {{{decision}}}
- Applied policy: {{{policyName}}} v{{{policyVersion}}}
- Decision bands used by the pipeline: score > 720 => Approved; 620 < score <= 720 => Pending; score <= 620 => Denied.
- Rate rule used by the pipeline: rate = 25 - (score / 850) * 20, so higher scores earn lower rates.

Write the output as follows:
- summary: 2-3 sentences. State the decision, which band the score falls into, how the offered rate relates to the score, and that the decision follows the applied policy.
- keyFactors: 3-5 factors. Derive them strictly from the context above (score band relative to the 720/620 thresholds, interest-rate positioning within the 5-25% simulated range, requested amount/term as affordability considerations, policy version applied). Mark each as Positive, Negative or Neutral relative to the decision.
- suggestedActions: for Pending or Denied decisions, 2-4 realistic, generic improvement steps (e.g. reducing outstanding debt, lengthening credit history, borrowing a smaller amount, extending the term to lower monthly burden). For strong approvals (score > 780), return an empty list. Never suggest illegal or deceptive actions.
- disclaimer: one sentence stating this explanation describes a simulated demo decision for educational purposes and is not financial advice, a credit offer, or a real lending decision.

Here is the explanation:
Summary: {{summary}}
{{#each keyFactors}}
- Factor: {{factor}} | Impact: {{impact}} | Detail: {{detail}}
{{/each}}
Suggested actions:
{{#each suggestedActions}}
- {{{this}}}
{{/each}}
Disclaimer: {{disclaimer}}`,
});

const explainCreditDecisionFlow = ai.defineFlow(
  {
    name: 'explainCreditDecisionFlow',
    inputSchema: ExplainCreditDecisionInputSchema,
    outputSchema: ExplainCreditDecisionOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
