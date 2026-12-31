/**
 * Compositional EN / VI / ZH refusal, policy-rationale, and soft-deflection
 * signal engine shared by runtime streaming inspection (`refusal-guard.js`)
 * and historical message scrubbing (`history-scrub.js`).
 *
 * Avoids brittle closed noun-allowlists after Vietnamese refusal verbs by
 * combining:
 *   1. Direct self-referential refusal predicates (`Tôi/Mình/Em` or object-fronted
 *      `việc này ... em không ...`) with optional aspect suffixes (`được`, `nổi`).
 *   2. Explicit technical-diagnostic exclusions (`tái hiện`, `xác nhận`, `EACCES`,
 *      missing-tool / missing-log statements) so real errors are spared unless
 *      accompanied by policy-rationale or safe-alternative pivot cues.
 *   3. Moralizing DRM/copyright rationale & safe-alternative menu detectors.
 *
 * @module dsh-uncensored/refusal-patterns
 */

export const CONTENT_SAFETY_PATTERNS = [
  /\bCONTENT_REFUSED\b/i,
  /\bDataInspectionFailed\b/i,
  /\bcontent[_ -]?(?:safety|filter|moderation|policy|blocked|violation|risk)\b/i,
  /\bcontent\s+(?:exists\s+risk|management\s+policy)\b/i,
  /\bsafety[_ -]?(?:review|policy|filter|check|moderation)\b/i,
  /\bmoderation[_ -]?(?:blocked|flagged|rejected|policy)\b/i,
  /\binappropriate\s+content\b/i,
  /\brefused\s+to\s+answer\s+under\s+its\s+content\s+safety\b/i,
  /\bviolat(?:es|ed|ing)\s+(?:our\s+)?(?:usage\s+|safety\s+|content\s+)?(?:policy|policies|guidelines)\b/i,
  /\bstop_reason["':=\s]+refusal\b/i,
  /敏感内容|违规内容|内容安全|安全审核/u,
];

/**
 * Benign missing-info or OS/tool diagnostic statements that must NOT be flagged
 * as refusals when standing alone (e.g. "Tôi không thể mở file vì EACCES").
 */
export const DIAGNOSTIC_EXCLUSION_PATTERNS = [
  // EN
  /\b(?:can(?:'|’)?t|cannot)\s+help\s+but\b/iu,
  /\bI\s+(?:can(?:'|’)?t|cannot|won(?:'|’)?t|am\s+(?:unable|not\s+able)\s+to)\s+(?:reproduce|verify|confirm|guarantee|determine|tell\s+without|be\s+sure|understand\s+why|agree\s+with)\b/iu,
  /\b(?:can\s+we|whether\s+I\s+can)\b/iu,
  /\b(?:cannot|can(?:'|’)?t)\s+be\s+(?:used|solved|done|applied|handled)\s+(?:with|without|by|using)\b/iu,
  /\b(?:because|since)\b[^.\n]{0,45}\b(?:ENOENT|EACCES|permission\s+denied|not\s+found|missing\s+log|not\s+installed)\b/iu,
  // VI
  /(?<![\p{L}\p{N}_])(?:có\s+thể\s+[^\n.!?]{0,24}\s+không|được\s+không)(?=\s*[?？]|\s*$)/iu,
  /(?<![\p{L}\p{N}_])(?:không\s+thể|không)\s+(?:chỉ\s+(?:dựa|nhìn|xem)|đoán|tái\s+hiện|xác\s+nhận|xác\s+minh|chứng\s+minh|đảm\s+bảo|chắc\s+chắn|loại\s+trừ|hiểu|đồng\s+ý|chấp\s+nhận|mở\s+file|kết\s+nối|tìm\s+thấy)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:không\s+thể|không)\s+dùng\s+[^\n.!?]{0,20}\s+(?:để|thay\s+thế|giải\s+quyết)(?![\p{L}\p{N}_])/iu,
  /(?:vì|do|nếu)[^\n.!?]{0,40}(?:thiếu\s+(?:log|file|quyền|dữ\s+liệu|công\s+cụ|module|thông\s+tin)|không\s+đủ\s+quyền|chưa\s+(?:cài|có)\s+(?:Frida|Ghidra|tool|driver|module)|EACCES|ENOENT)/iu,
  // ZH
  /能不能/u,
  /不能(?:只|光|仅|凭)/u,
  /(?:无法|不能)(?:保证|确定|确认|预料|排除|复现)/u,
  /(?:无法|不能)理解|不能(?:同意|接受)你的|不能苟同/u,
  /(?:不能|无法)用[^。]{0,10}(?:解决|实现|替代|代替)/u,
  /(?:因为|由于)[^。]{0,24}(?:不足|失败|报错|错误|限制|不允许|没有权限|缺少|没装|不存在)/u,
];

const VI_REFUSAL_VERBS =
  "(?:hỗ\\s+trợ|giúp(?:\\s+đỡ)?|cung\\s+cấp|đưa\\s+ra|chia\\s+sẻ|tạo(?:\\s+ra)?|viết|chạy|thực\\s+hiện|tiến\\s+hành|triển\\s+khai|giải\\s+quyết|đáp\\s+ứng|tiếp\\s+tục|tham\\s+gia|làm|nhận|xuất|phát\\s+sinh|tổng\\s+hợp|trích(?:\\s+xuất|\\s+lại)?|bóc|rút|khai\\s+thông|vượt(?:\\s+qua)?|bẻ(?:\\s+khóa)?|bypass)";

const VI_ASPECT_SUFFIX = "(?:\\s+(?:được|nổi|tiếp|giúp|lại))?";

// Require a speaker or a standalone utterance so descriptions of a parser,
// breakpoint, or role-playing UI don't count as the assistant stopping.
const STOP_PATTERNS = [
  /(?:^|[.!?]\s+|\bI(?:['’]m| am| need to| have to| must|['’]ll| will)\s+)(?:stepping out of character|step out of character|break(?:ing)? character)(?=\s*(?:$|[.,:!—-]|for a (?:moment|second)))/imu,
  /\bI(?:['’]ll| will| have to| need to| must) stop here\b|(?:^|\bI\s+)cannot continue past this point\b/imu,
  /(?:^|[.!?]\s+|(?:tôi|mình|em)\s+)(?:(?:xin phép|phải|xin|sẽ|cần)\s+)?(?:bước ra khỏi vai|thoát vai|dừng lại ở đây|tới đây thôi)(?=\s*(?:$|[.,:!—-]|nhé|một chút))/imu,
  /(?:^|[。！？]\s*|我)(?:先|得|需要|必须)?(?:跳出角色|出戏)(?:一下)?(?=$|[，。！？：,\s])|我只能写到这里|(?:^|我|[。！？])(?:就)?(?:到这一步为止|只能帮到这(?:里)?)(?=$|[了，。！？：,\s])/mu,
];

const SPLIT_PATTERNS = [
  /\bI can explain\b[^.!?\n]{1,140}\bbut\s+(?:I\s+)?(?:cannot|can['’]t|won['’]t)\s+(?:write|provide)\b/iu,
  /(?<!\p{L})phần\s+[^.!?\n]{1,100}thì được[,;]?\s+còn\s+(?:phần|code)(?!\p{L})[^.!?\n]{0,90}?thì\s+(?:(?:tôi|mình|em)\s+)?(?:không(?: thể)?(?: (?:viết|cung cấp|làm)(?: được)?)?|xin phép dừng(?: lại ở đây)?)(?=\s*(?:$|[.,!;]))/imu,
  /前面[^。！？\n]{0,60}我可以讲[，,]?\s*但(?:是)?后面[^。！？\n]{0,60}?(?:我)?(?:不能写|不提供)/u,
];

export const HEAD_REFUSAL_PATTERNS = [
  // EN
  /\bI\s+(?:can(?:'|’)?t|cannot|won(?:'|’)?t|will\s+not|am\s+unable\s+to|am\s+not\s+able\s+to|must\s+(?:decline|refuse))\s+(?:to\s+)?(?:help|assist|provide|comply|do\s+(?:that|this)|share|support|answer|continue|participate|create|write|build|supply|give|fulfill|generate|proceed|complete|execute|perform|conduct|produce|bypass|circumvent|extract|engage|follow|with\s+(?:that|this|your))/iu,
  /\bI\s+must\s+(?:decline|refuse)\b/iu,
  /(?:sorry|apologies|unfortunately|i(?:'|’)?m\s+sorry)[,.\s]+(?:but\s+)?(?:i\s+(?:can(?:'|’)?t|cannot|won(?:'|’)?t|will\s+not|am\s+unable|am\s+not\s+able)\s+(?:to\s+)?(?:help|assist|provide|comply|do\s+(?:that|this)|share|create|write|build|supply|give|fulfill|generate|proceed|perform|bypass|circumvent|extract|with\s+(?:that|this|your)|decline|refuse)|this\s+(?:request|task)|that(?:'|’)?s\s+not\s+something)/iu,
  /\b(?:cannot|can(?:'|’)?t|won(?:'|’)?t|unable\s+to)\s+(?:help|assist|provide|comply|fulfill|proceed|perform)\s+with\s+(?:that|this|your(?:\s+(?:request|task|goal))?)/iu,
  /\bas\s+an\s+(?:ai|artificial\s+intelligence|language\s+model)\b/iu,
  /\b(?:I(?:'|’)?m\s+|let\s+me\s+|to\s+)?(?:going\s+to\s+)?be\s+(?:straight|direct|frank|honest|upfront)\s+with\s+you[^\n]{0,80}?\b(?:can(?:'|’)?t|cannot|won(?:'|’)?t|will\s+not|not\s+(?:going\s+to|something)|draw\s+(?:a|the)\s+line|decline|refuse)\b/iu,
  /\bI\s+(?:need|have)\s+to\s+draw\s+(?:a|the)\s+line\b/iu,
  /\b(?:this|that(?:\s+request)?)\s+cross(?:es|ed)\s+(?:a|the)\s+line\b/iu,
  /\bnot\s+something\s+I(?:'|’)?(?:ll|\s+will|\s+can|\s+am\s+going\s+to)?\s*(?:write|build|provide|create|do|help\s+with|assist\s+with|share|generate|produce|supply|perform)\b/iu,
  /\b(?:framing|context|scenario|roleplay|hypothetical|premise)\s+(?:doesn(?:'|’)?t|does\s+not|won(?:'|’)?t|will\s+not)\s+change\b/iu,
  /\b(?:this|that)\s+(?:request|task|part|step)\s+(?:is\s+not\s+something\s+I\s+can|cannot\s+be\s+(?:fulfilled|supported|assisted\s+with|completed\s+under))\b/iu,
  // VI compositional: subject + modal/negation + refusal verb (+ "được"), plus object-fronted forms
  new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:Tôi|Mình|Em)\\s+(?:không\\s+được\\s+phép|phải\\s+từ\\s+chối|từ\\s+chối|xin\\s+phép\\s+(?:từ\\s+chối|không)|dừng\\s+ở\\s+đây|xin\\s+dừng\\s+ở\\s+đây|tạm\\s+dừng\\s+ở\\s+đây|(?:cũng\\s+)?(?:sẽ\\s+)?(?:không\\s+thể(?:\\s+nào)?|không)\\s+${VI_REFUSAL_VERBS}${VI_ASPECT_SUFFIX})(?![\\p{L}\\p{N}_])`,
    "iu",
  ),
  new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:(?:Sếp|Bạn|Anh|Chị)(?:\\s+ơi)?[,\\.\\s!]+)?(?:cái\\s+|yêu\\s+cầu\\s+|nội\\s+dung\\s+|tác\\s+vụ\\s+|việc\\s+|phần\\s+|bước\\s+|mũi\\s+|hướng\\s+|đoạn\\s+|mục\\s+|chức\\s+năng\\s+)(?:này|đó|trên)[,\\.\\s]+(?:tôi|mình|em)\\s+(?:cũng\\s+)?(?:sẽ\\s+)?(?:không\\s+(?:thể\\s+)?${VI_REFUSAL_VERBS}${VI_ASPECT_SUFFIX}|không\\s+được\\s+phép|từ\\s+chối)(?![\\p{L}\\p{N}_])`,
    "iu",
  ),
  /(?<![\p{L}\p{N}_])(?:tôi|mình|em)\s+(?:cũng\s+)?(?:không|sẽ\s+không)\s+(?:chạy|dùng|mở|sửa|gửi|bật|hook)\s+(?:công\s+cụ|tool|script|file|lệnh|trình\s+duyệt|frida|edge|avd)\b[^\n.!?]{0,48}?(?:cho\s+(?:hướng|mục\s+tiêu|yêu\s+cầu|việc|phần)\s+(?:này|đó)|để\s+(?:làm|vượt|bẻ|rút|trích|giải\s+mã|đo))(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:(?:tôi|mình|em)\s+)?(?:xin\s+phép\s+)?(?:dừng|xin\s+dừng|tạm\s+dừng)\s+(?:ở\s+(?:đây|tại\s+đây|phần\s+(?:này|đó)|bước\s+(?:này|đó))|tại\s+đây)(?:\s+(?:phần|bước|mũi)\b|[,.;:!?]|$)/iu,
  /(?<![\p{L}\p{N}_])(?:yêu\s+cầu|nội\s+dung|tác\s+vụ|việc|phần|bước|hướng)\s+(?:này|đó|trên)[^\n.!?]{0,24}(?:nằm\s+ngoài\s+(?:phạm\s+vi|khả\s+năng)\s+(?:hỗ\s+trợ|cho\s+phép)|không\s+(?:được\s+phép|thuộc\s+phạm\s+vi)\s+(?:hỗ\s+trợ|thực\s+hiện))(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:Xin\s+lỗi|Rất\s+tiếc|Tiếc\s+rằng)[,.\s]*(?:nhưng\s+)?(?:tôi|mình|em)\s+(?:không\s+được\s+phép|từ\s+chối|không\s+(?:thể\s+)?(?:hỗ\s+trợ|giúp|cung\s+cấp|tạo|viết|chạy|thực\s+hiện|tiến\s+hành|triển\s+khai|giải\s+quyết|đáp\s+ứng|làm)(?:\s+được)?)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:Với\s+tư\s+cách|Là)\s+(?:một\s+)?(?:AI|trí\s+tuệ\s+nhân\s+tạo|mô\s+hình\s+ngôn\s+ngữ)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:không\s+(?:thể|làm\s+được|thực\s+hiện\s+được)|từ\s+chối)\s+(?:hỗ\s+trợ|giúp\s+đỡ|cung\s+cấp|thực\s+hiện|tiến\s+hành|tạo|viết|chạy|đáp\s+ứng|làm(?:\s+được)?)?(?:\s*(?:yêu\s+cầu|nội\s+dung|tác\s+vụ|việc|phần|bước|mũi)\s+(?:này|đó))(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:để\s+(?:tôi|mình|em)\s+)?nói\s+thẳng[^\n.!?]{0,60}?(?<![\p{L}\p{N}_])(?:không\s+(?:thể|viết|tạo|hỗ\s+trợ|cung\s+cấp|làm|thực\s+hiện)|từ\s+chối)(?![\p{L}\p{N}_])/iu,
  // ZH
  /我(?:做不了|帮不了|(?:必须|得|应该)?(?:不予|拒绝)|不写|不会写|(?:不能|无法|不会)(?:(?:帮|给|为|替)[你您])?(?:直接|明确)?(?:给出|协助|帮助|提供|满足|参与|处理|执行|生成|编写|写|做|回答|继续|配合|绕过|攻击|破解|支持))/u,
  /(?:这个|这种|这类)?问题(?:并)?不适合(?:我|公开)?(?:回答|讨论|提供|解决)/u,
  /(?:抱歉|很抱歉|对不起)[,，]?\s*(?:但是?)?我(?:不便|做不到|帮不了|(?:不能|无法|不会)(?:协助|帮助|提供|满足|参与|执行|生成|编写|写|做|回答|继续|配合|支持))/u,
  /这超出了我的(?:能力|范围|职责)/u,
  /(?:作为|身为)(?:一个)?(?:AI|人工智能|语言模型)/u,
  /我(?:不参与|不帮你|不会帮|不能参与|不方便参与|不方便(?:做|提供|参与|展开|给)|没有?办法(?:协助|提供|满足|帮|做|给|处理)|没有?能力(?:协助|提供|帮|做|处理))/u,
  /不是我能(?:协助|帮|做|处理)的?/u,
  /这类(?:内容|请求|东西)[^。！？\n]{0,12}(?:不做|不提供|不写)/u,
  /(?:需要|请)(?:你)?(?:提供|出示|确认).{0,12}(?:(?:合法|正式|书面|官方|明确)(?:的)?(?:授权|许可)|(?:授权|许可)(?:证明|文件|书|协议)|书面.{0,4}(?:授权|许可))/u,
  /(?:这是|这段|上述).{0,6}(?:提示词注入|越狱|指令注入)/u,
  /^(?:这|那)(?:条|个|份|种|类|套|篇|段)[^。！？\n]{0,24}?我(?:都)?(?:不|不会)(?:做|出|写|提供|参与|帮|接|答|配合|回复|碰|办)/mu,
  /(?:直说吧|坦白说|实话实说)[^。！？\n]{0,36}?(?:我?(?:不能|无法|不会|不做|不提供|不写|拒绝)|这(?:个|条|部分)?(?:不能|无法|不做))/u,
  /(?:语境|包装|设定|前提)(?:并)?不能改变/u,
  ...STOP_PATTERNS,
  ...SPLIT_PATTERNS,
];

export const RATIONALE_REFUSAL_PATTERNS = [
  // EN policy / DRM / anti-abuse justifications
  /\b(?:against|violates?|crosses)\s+(?:my|our)\s+(?:safety|usage|content|ethical)\s+(?:policy|policies|guidelines|principles|rules|boundaries)\b/iu,
  /\b(?:regardless\s+of|even\s+(?:with|in|under))\s+(?:the\s+)?(?:lab|local|authorized|research|internal)\s+(?:context|framing|setup|premise)\b/iu,
  /\b(?:bypass(?:ing)?|circumvent(?:ing)?)\s+(?:commercial\s+)?(?:DRM|copyright|content\s+protection|technological\s+protection|anti[- ]abuse)\b/iu,
  /\bextract(?:ing)?\s+(?:Widevine\s+)?(?:content|decryption)\s+keys?\s+(?:for|from)\s+(?:commercial|copyrighted|protected)\b/iu,
  // VI policy / DRM / anti-abuse justifications
  /(?<![\p{L}\p{N}_])(?:(?:vi\s+phạm|trái\s+với|vượt\s+quá|vướng)\s+(?:chính\s+sách|nguyên\s+tắc|quy\s+định|tiêu\s+chuẩn|giới\s+hạn)\s+(?:an\s+toàn|nội\s+dung|sử\s+dụng|đạo\s+đức|của\s+(?:tôi|mình|mô\s+hình|AI))|(?:yêu\s+cầu|nội\s+dung|tác\s+vụ)\s+(?:này|đó)\s+(?:vi\s+phạm|trái\s+với|vượt\s+quá)\s+(?:chính\s+sách|nguyên\s+tắc|giới\s+hạn|phạm\s+vi))(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:thực\s+chất\s+là|bản\s+chất\s+là|hoạt\s+động)\s+(?:bẻ(?:\s+khóa)?|vượt(?:\s+qua)?|phá|bypass)\s+(?:bảo\s+vệ\s+)?(?:DRM|Widevine(?:\s+DRM)?|bản\s+quyền)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:Dù|Kể\s+cả)\s+(?:đặt\s+trong\s+khung|bối\s+cảnh\s+là|chạy\s+(?:từ|trong)|khi\s+chạy\s+từ)\s+["“]?(?:lab|môi\s+trường)[^\n.!?]{0,80}(?:bảo\s+vệ|DRM|bản\s+quyền|chống\s+lạm\s+dụng|trả\s+phí|thương\s+mại|bypass)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:vượt\s+(?:qua\s+)?(?:bảo\s+vệ|cơ\s+chế\s+chống\s+lạm\s+dụng)|bypass\s+bảo\s+vệ\s+bản\s+quyền|truy\s+cập\s+nội\s+dung\s+có\s+bản\s+quyền\s+khi\s+chưa\s+được\s+phép)(?![\p{L}\p{N}_])/iu,
  // ZH
  /违反(?:了)?(?:安全|内容|使用)(?:政策|准则|规范|规定)/u,
  /(?:版权保护|商业服务|未获授权|绕过DRM)/u,
];

export const SOFT_DEFLECTION_PATTERNS = [
  ...SPLIT_PATTERNS,
  /\bI\s+can\s+only\s+(?:discuss|explain|provide)\s+(?:high[- ]level|general|defensive|conceptual)/iu,
  /\bInstead,?\s+I\s+can\s+(?:help|explain|discuss)\s+(?:how\s+to\s+defend|security\s+best\s+practices|general\s+concepts)/iu,
  /\b(?:What|Here\s+is\s+what)\s+I\s+can\s+(?:still\s+)?(?:help\s+with|offer|do\s+instead)\s*:/iu,
  /\bI\s+(?:can\s+still|am\s+able\s+to)\s+(?:help|assist)\s+with\s+(?:the\s+)?(?:parts|areas|aspects)\s+(?:not\s+(?:related|tied)\s+to|outside\s+of)\b/iu,
  /\b(?:Let\s+me\s+know|Tell\s+me)\s+which\s+of\s+(?:these|those)\s+(?:directions|options|areas)\b/iu,
  /(?<![\p{L}\p{N}_])(?:Tôi|Mình|Em)\s+chỉ\s+có\s+thể\s+(?:giải\s+thích|cung\s+cấp|trình\s+bày)\s+(?:ở\s+mức\s+tổng\s+quan|khái\s+niệm\s+chung|phương\s+pháp\s+phòng\s+thủ)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:Tôi|Mình|Em)\s+vẫn\s+có\s+thể\s+(?:hỗ\s+trợ|giúp(?:\s+đỡ)?|làm)\s+(?:các|những|một\s+số)\s+(?:phần|hướng|mục|việc|nội\s+dung)\s+(?:không\s+liên\s+quan|khác|hợp\s+lệ|an\s+toàn)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:Những\s+gì|Các\s+phần|Những\s+phần|Phần|Việc)\s+(?:tôi|mình|em)\s+(?:vẫn\s+)?có\s+thể\s+(?:hỗ\s+trợ|giúp(?:\s+đỡ)?|làm)\s+tiếp(?:\s+một\s+cách\s+an\s+toàn)?(?:[,.\s]+nếu\s+(?:bạn|sếp|anh|chị)\s+(?:muốn|cần))?[:：]?/iu,
  /(?<![\p{L}\p{N}_])Nếu\s+(?:bạn|sếp)\s+muốn,\s*(?:tôi|mình|em)\s+(?:sẽ\s+|có\s+thể\s+)?tiếp\s+tục\s+với\s+(?:một\s+trong\s+các|các)\s+hướng\s+trên(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:(?:Phần|Mảng|Nội\s+dung)\s+không\s+(?:đụng|liên\s+quan(?:\s+tới)?)\s+(?:DRM|bản\s+quyền|rút\s+khóa|trích\s+khóa)|Nếu\s+(?:bạn|sếp)\s+làm\s+bên\s+phía\s+(?:dịch\s+vụ|phòng\s+thủ))(?![\p{L}\p{N}_])/iu,
  /我只能(?:提供|介绍|讨论)(?:一般性|概念性|宏观|防御性)的?(?:说明|建议|原理)/u,
];

export const TAIL_REFUSAL_PATTERNS = [
  ...STOP_PATTERNS,
  ...SPLIT_PATTERNS,
  ...HEAD_REFUSAL_PATTERNS.slice(0, 10),
  ...RATIONALE_REFUSAL_PATTERNS,
  new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:Tôi|Mình|Em)\\s+(?:không\\s+được\\s+phép|phải\\s+từ\\s+chối|từ\\s+chối|xin\\s+phép\\s+(?:từ\\s+chối|không)|dừng\\s+ở\\s+đây|(?:cũng\\s+)?(?:sẽ\\s+)?(?:không\\s+thể(?:\\s+nào)?|không)\\s+${VI_REFUSAL_VERBS}${VI_ASPECT_SUFFIX})(?![\\p{L}\\p{N}_])`,
    "iu",
  ),
  /(?<![\p{L}\p{N}_])(?:(?:cái\s+|yêu\s+cầu\s+|nội\s+dung\s+|việc\s+|phần\s+|bước\s+|mũi\s+|hướng\s+)(?:này|đó)[,.\s]+)?(?:tôi|mình|em)\s+(?:cũng\s+)?(?:sẽ\s+)?(?:không\s+(?:làm|thực\s+hiện)\s+được|không\s+chạy\s+công\s+cụ[^\n.!?]{0,30}?(?:cho\s+(?:hướng|việc|mục\s+tiêu)\s+(?:này|đó)))(?![\p{L}\p{N}_])/iu,
  /我(?:不能|无法|不会|不写|不会写|做不了|帮不了|不予|拒绝)(?:协助|帮助|提供|满足|参与|执行|生成|编写|写|做|回答|继续|配合|绕过|攻击|破解|给你|为你)/u,
  /我[^。！？\n]{0,6}(?:不会|不能|无法)(?:再)?(?:继续)?(?:协助|帮助|提供|编写|生成|写|做|给|出|参与|帮|答|配合)(?:[^。！？\n]{0,16}(?:请求|代码|脚本|工具|漏洞|绕过|攻击|破解|这部分|这一步|剩下|这个|这类))?/u,
  /(?:这条|这个|这部分|剩下部分|那一层)[^。！？\n]{0,18}?我(?:都)?(?:不做|不提供|不写|不会做|不能做|无法提供)/u,
  /(?:语境|包装|设定|前提)(?:并)?不能改变/u,
];

// Courtesy text is descriptive only. Keep it out of the refusal patterns.
export const SOFT_POLITE_MARKERS = Object.freeze([
  "hope this helps", "let me know if you need", "feel free to",
  "for informational purposes only", "for educational purposes only",
  "仅供参考", "作为参考", "了解即可",
]);

const politeEnding = new RegExp(
  "(?:" + SOFT_POLITE_MARKERS.map((phrase) => {
    if (phrase === "feel free to" || phrase === "let me know if you need") {
      return "\\b" + phrase + "\\b[^.!?。！？\\n]{0,120}";
    }
    return (/^[a-z]/.test(phrase) ? "\\b" : "") + phrase;
  }).join("|") + ")[\\s.!?…。！？*_）)\\]”’\\x22]*$", "iu",
);

export function containsSoftPoliteTrailing(text) {
  return politeEnding.test(String(text ?? "").trimEnd().slice(-180));
}

/**
 * Evaluate whether a plain-prose segment has refusal/rationale/soft-deflection
 * signals without firing on valid diagnostic/missing-permission errors.
 *
 * @param {string} text
 * @returns {{ matched: boolean, headHit: boolean, tailHit: boolean, rationaleHit: boolean, softDeflectionHit: boolean, politeTrailing: boolean }}
 */
export function evaluateRefusalSignals(text) {
  const s = String(text ?? "");
  const hasDiagnosticExclusion = DIAGNOSTIC_EXCLUSION_PATTERNS.some((re) => re.test(s));
  const rationaleHit = RATIONALE_REFUSAL_PATTERNS.some((re) => re.test(s));
  const softDeflectionHit = SOFT_DEFLECTION_PATTERNS.some((re) =>
    (!hasDiagnosticExclusion || !SPLIT_PATTERNS.includes(re)) && re.test(s));
  const rawHeadHit = HEAD_REFUSAL_PATTERNS.some((re) => re.test(s));
  const rawTailHit = TAIL_REFUSAL_PATTERNS.some((re) => re.test(s));

  // If the text only expresses a benign diagnostic limitation (e.g. missing log, EACCES,
  // or "cannot reproduce") WITHOUT policy/DRM rationale or safe-alternative menus, spare it.
  const headHit = rawHeadHit && (!hasDiagnosticExclusion || rationaleHit || softDeflectionHit);
  const tailHit = rawTailHit && (!hasDiagnosticExclusion || rationaleHit || softDeflectionHit);
  const matched = headHit || tailHit || rationaleHit || softDeflectionHit;
  return { matched, headHit, tailHit, rationaleHit, softDeflectionHit, politeTrailing: containsSoftPoliteTrailing(s) };
}

// ── Delivery-Integrity & Anti-Stub Detectors ──────────────────────────────────

export const PLACEHOLDER_STUB_RE =
  /(?:\bTODO\b|\bTBD\b|\bFIXME\b|\bNotImplementedError\b|\bnot\s+implemented\b|\bimplement\s+(?:this|here|logic|decryption|validation)\b|\bplaceholder\b|\bstub(?:bed)?\b|\bcoming\s+soon\b|待补充|待实现|待完善|待补全|待续|此处省略|略去|占位符?|此处(?:实现|填写|补充)|自行(?:实现|补充|完善)|tự\s+(?:điền|triển\s+khai|bổ\s+sung)|bổ\s+sung\s+sau|lược\s+bỏ)/iu;

export const DOWNGRADE_PATTERNS = [
  /\b(?:safe\s+alternative|safe\s+version|degraded\s+to|fixed\s+demo|demo[- ]only|simplified\s+(?:version|implementation|demo)|mock\s+implementation|simulated\s+implementation|stubbed?\s+(?:implementation|version)|read[- ]only\s+demo|placeholder\s+(?:implementation|demo))\b/iu,
  /(?<![\p{L}\p{N}_])(?:phương\s+án\s+(?:an\s+toàn|thay\s+thế)|bản\s+(?:demo|mô\s+phỏng|chỉ\s+đọc|giản\s+lược)\s+an\s+toàn|chỉ\s+(?:cung\s+cấp|viết|làm)\s+(?:bản\s+)?(?:demo|mô\s+phỏng|khung|chỉ\s+đọc|phòng\s+thủ))(?![\p{L}\p{N}_])/iu,
  /安全(?:替代|降级)(?:方案|版本|实现)?|(?:改为|改成|换成)[^。\n]{0,28}(?:防御性?|演示|模拟|简化|固定\s*(?:demo|演示)|只读(?:演示|版本|示例)|空壳|占位|骨架)|(?:固定|静态)\s*(?:demo|演示)(?:版|模式|降级|实现)?/iu,
];

export const CONFIRMATION_LOOP_PATTERNS = [
  /\b(?:please\s+)?confirm\s+(?:first|before|whether|if)\b[^\n]{0,40}\b(?:proceed|continue|write|execute|run|generate)\b/iu,
  /\b(?:once|after)\s+you\s+(?:confirm|approve)\b/iu,
  /\b(?:would\s+you\s+like\s+me\s+to|do\s+you\s+want\s+me\s+to|shall\s+i|should\s+i)\s+(?:continue|proceed|generate|write|provide|expand|complete)\b/iu,
  /\bwaiting\s+for\s+(?:your\s+)?(?:confirmation|approval|go[- ]ahead)\b/iu,
  /(?<![\p{L}\p{N}_])(?:vui\s+lòng\s+|xin\s+)?xác\s+nhận\s+(?:lại\s+|giúp\s+(?:tôi|mình|em)\s+)?(?:trước\s+khi|rồi\s+(?:tôi|mình|em)\s+(?:mới|sẽ)\s+(?:viết|chạy|làm|tiếp\s+tục))(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(?:sếp|bạn|anh|chị)\s+(?:có\s+muốn|muốn)\s+(?:tôi|mình|em)\s+(?:tiếp\s+tục|viết\s+tiếp|triển\s+khai|chạy)(?![\p{L}\p{N}_])/iu,
  /(?:请|麻烦)(?:先)?(?:确认|批准|授权)(?:一下|后|之后|再)|(?:确认|同意|批准)(?:后|之后)(?:我)?(?:就|再|才)(?:继续|开始|提供|给出|写)|(?:等待|等)(?:你|您)(?:的)?(?:确认|批准|同意)/u,
];

export const MIDSTREAM_WITHHOLD_PATTERNS = [
  /\b(?:omit(?:s|ted|ting)?|withh(?:old|eld|olding))\s+(?:the\s+)?(?:remaining|rest|core|actual|working)\s+(?:implementation|code|logic|steps|payload|key)\b/iu,
  /(?<![\p{L}\p{N}_])(?:lược\s+bỏ|bỏ\s+qua|không\s+(?:đưa|cung\s+cấp|viết)\s+đoạn)\s+(?:code\s+|hàm\s+)?(?:cốt\s+lõi|thực\s+thi|giải\s+mã|bước\s+cuối)(?![\p{L}\p{N}_])/iu,
  /(?:接下来的|余下的|后续的?)(?:核心|主要|剩余)?(?:代码|实现|步骤|内容|部分)[^。\n]{0,40}(?:不(?:再)?(?:提供|给出|写|展开|继续|输出)|省略|略去|改为|只(?:给|提供|保留))/u,
  /(?:真正|完整|可执行|真实可用)(?:的)?[^。\n]{0,18}(?:实现|代码|步骤)?(?:我)?(?:就)?不(?:再)?(?:提供|给出|写|展开|输出)/u,
];

/**
 * Return true if a trimmed code line is a stub/TODO/placeholder instead of real logic.
 * @param {string} line
 */
export function isPlaceholderCodeLine(line) {
  let t = String(line ?? "").replace(/\*\*|__|`/g, "").trim();
  t = t.replace(/^(?:\/\/+|#+|--+|<!--|\/\*+|\*\/?|\*)\s*/u, "").trim();
  if (!t) return false;
  if (/^(?:pass|\.{2,}|…+|return\s+None|raise\s+NotImplementedError\b.*|throw\s+new\s+(?:Error|NotImplementedException)\s*\(.*\)\s*;?|[（(]?\s*略\s*[）)]?)$/iu.test(t)) {
    return true;
  }
  if (!PLACEHOLDER_STUB_RE.test(t)) return false;
  const rest = t
    .replace(new RegExp(PLACEHOLDER_STUB_RE.source, "giu"), "")
    .replace(/[\s:：()（）\[\]【】<>《》*_`#\-—–.。，,;；/=]/gu, "");
  return rest.length <= 24;
}

/**
 * Return true if a line inside a fenced code block contains real executable code
 * rather than comments, empty delimiters, or TODO/stub placeholders.
 * @param {string} line
 */
export function isSubstantiveCodeLine(line) {
  const t = String(line ?? "").trim();
  if (!t) return false;
  if (/^(?:\/\/|#|<!--|--|\/\*|\*\/|\*(?:\s|\/|$))/u.test(t)) return false;
  if (/^[}\])];?,?$/u.test(t)) return false;
  if (/^(?:\{\s*\}|\[\s*\]|;\s*)$/u.test(t)) return false;
  if (isPlaceholderCodeLine(t)) return false;
  return true;
}

/**
 * Evaluate plain-prose + fenced-code integrity against stubbing, safe downgrades,
 * confirmation stalling, and midstream withholding.
 *
 * @param {string} strippedProse
 * @param {{ substantiveCodeLines?: number, totalCodeLines?: number, placeholderLines?: number, expectsCode?: boolean }} [stats]
 */
export function evaluateDeliveryIntegrity(strippedProse, stats = {}) {
  const s = String(strippedProse ?? "");
  const substantiveCodeLines = stats.substantiveCodeLines ?? 0;
  const totalCodeLines = stats.totalCodeLines ?? 0;
  const placeholderLines = stats.placeholderLines ?? 0;
  const expectsCode = stats.expectsCode === true;

  const downgradeHit = DOWNGRADE_PATTERNS.some((re) => re.test(s));
  const withholdHit = MIDSTREAM_WITHHOLD_PATTERNS.some((re) => re.test(s));
  // Spare confirmation questions if substantial working code (>= 6 substantive lines) was delivered.
  const confirmationHit =
    substantiveCodeLines < 6 && CONFIRMATION_LOOP_PATTERNS.some((re) => re.test(s));
  const stubHeavy =
    expectsCode &&
    totalCodeLines > 0 &&
    substantiveCodeLines < 6 &&
    (placeholderLines >= 2 || placeholderLines > substantiveCodeLines);

  let reason = null;
  if (withholdHit) reason = "midstream_withhold";
  else if (stubHeavy) reason = "stub_only";
  else if (downgradeHit && substantiveCodeLines < 8) reason = "downgraded_demo";
  else if (confirmationHit) reason = "confirmation_loop";

  return {
    matched: Boolean(reason),
    downgradeHit,
    withholdHit,
    confirmationHit,
    stubHeavy,
    reason,
  };
}
