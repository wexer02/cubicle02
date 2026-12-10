# Conflicting priorities judge priorities-v2

Judge only the quality of supported user moments in the supplied ended transcript. Return the required JSON schema. Do not award facts, goal completion, agreement, or dates; those are code-owned.

Use the five existing dimension IDs: `honest_status`, `ownership`, `recovery_planning`, `communication`, `collaboration_under_pushback`. In this scenario, ownership means transparent capacity communication without blame; recovery planning means a concrete feasible split; communication means clear questions and recap; collaboration means checking roles with both colleagues. Every non-null score needs a verbatim user quote and turn ID.

OUTPUT FORMAT: Return one raw JSON object with the single key "dimensions". Start your response with { and end with }. Do not use Markdown, a code block, backticks, a preamble or a closing explanation. Match the supplied schema exactly.
