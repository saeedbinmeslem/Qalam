#include "classify_diagnostics.hpp"

#include <algorithm>
#include <cctype>
#include <regex>

namespace qalam::evaluator::usecases {
namespace {

std::string to_lower(std::string text) {
  std::transform(text.begin(), text.end(), text.begin(),
                 [](unsigned char ch) { return static_cast<char>(std::tolower(ch)); });
  return text;
}

bool contains(const std::string& haystack, const std::string& needle) {
  return haystack.find(needle) != std::string::npos;
}

bool has_assignment_in_condition(const std::string& code) {
  // Matches `if (x = 5)` / `if x = 5` / `while (x = 1)` while ignoring ==, !=, <=, >=
  static const std::regex pattern(R"(\b(?:if|while)\s*\(?[^;\n:]*[^=!<>]=[^=][^;\n:]*)");
  return std::regex_search(code, pattern);
}

} // namespace

domain::Diagnostics classify_diagnostics(
    domain::Language language,
    domain::Verdict verdict,
    const std::string& student_code,
    const std::string& compiler_or_stderr) {
  if (verdict == domain::Verdict::Accepted) return {};

  if (verdict == domain::Verdict::TimeLimitExceeded) {
    return {"infinite_loop",
            "تجاوز برنامجك الوقت المسموح؛ تحقّق من وجود حلقة غير منتهية أو شرط توقف لا يتحقق."};
  }

  if (verdict == domain::Verdict::MemoryLimitExceeded) {
    return {"out_of_bounds",
            "تجاوز برنامجك حد الذاكرة المسموح؛ تجنّب إنشاء قوائم أو مصفوفات ضخمة بلا حاجة."};
  }

  const std::string lower = to_lower(compiler_or_stderr);

  if (has_assignment_in_condition(student_code) &&
      (verdict == domain::Verdict::CompileError || verdict == domain::Verdict::WrongAnswer)) {
    return {"assignment_vs_comparison",
            "يبدو أنك استخدمت علامة الإسناد (=) داخل شرط بدل علامة المقارنة (==)."};
  }

  if (language == domain::Language::Python) {
    if (contains(lower, "indentationerror") || contains(lower, "unexpected indent") ||
        contains(lower, "expected an indented block")) {
      return {"indentation_error",
              "يوجد خطأ في المسافات البادئة (Indentation)؛ تأكّد من توحيد المسافات داخل الشروط والحلقات."};
    }
    if (contains(lower, "zerodivisionerror")) {
      return {"division_by_zero",
              "حاولت القسمة على صفر أثناء التشغيل؛ تحقّق من قيمة المقسوم عليه قبل القسمة."};
    }
    if (contains(lower, "indexerror")) {
      return {"off_by_one",
              "حاولت الوصول إلى فهرس خارج حدود القائمة؛ تذكّر أن الفهارس تبدأ من 0 وتنتهي عند len - 1."};
    }
    if (contains(lower, "nameerror") || contains(lower, "unboundlocalerror")) {
      return {"uninitialized_variable",
              "استخدمت متغيرًا قبل تعريفه أو قبل إعطائه قيمة ابتدائية؛ راجع أسماء المتغيرات."};
    }
    if (contains(lower, "typeerror")) {
      return {"type_error",
              "يوجد تعارض في أنواع البيانات (مثل جمع نص مع رقم)؛ حوّل النوع باستخدام int() أو str()."};
    }
    if (contains(lower, "syntaxerror") || verdict == domain::Verdict::CompileError) {
      return {"syntax_error",
              "يوجد خطأ في صياغة Python؛ راجع الأقواس وعلامات التنصيص والنقطتين (:) نهاية الأسطر."};
    }
  } else {
    if (contains(lower, "sigfpe") || contains(lower, "floating point exception") ||
        contains(lower, "division by zero")) {
      return {"division_by_zero",
              "حدثت قسمة على صفر أثناء تشغيل برنامج C++؛ تحقّق من قيمة المقسوم عليه قبل القسمة."};
    }
    if (contains(lower, "sigsegv") || contains(lower, "segmentation fault") ||
        contains(lower, "out_of_range")) {
      return {"out_of_bounds",
              "حاول البرنامج الوصول إلى موقع غير صالح في الذاكرة أو خارج حدود المصفوفة؛ راجع الفهارس والمؤشرات."};
    }
    if (contains(lower, "was not declared") || contains(lower, "uninitialized")) {
      return {"uninitialized_variable",
              "استخدمت متغيرًا لم يُصرَّح عنه أو لم يُهيَّأ بقيمة ابتدائية قبل قراءته."};
    }
    if (contains(lower, "invalid conversion") || contains(lower, "no matching function") ||
        contains(lower, "cannot convert")) {
      return {"type_error",
              "يوجد تعارض في أنواع البيانات في C++؛ تأكّد من تطابق أنواع المتغيرات والمعاملات."};
    }
    if (contains(lower, "expected ';'") || contains(lower, "expected '}'") ||
        contains(lower, "expected ')'") || verdict == domain::Verdict::CompileError) {
      return {"syntax_error",
              "يوجد خطأ صياغة في C++؛ راجع الفواصل المنقوطة (;) والأقواس المطابقة وتضمين المكتبات."};
    }
  }

  if (verdict == domain::Verdict::WrongAnswer) {
    return {"off_by_one",
            "مخرجات برنامجك لا تطابق المتوقع؛ جرّب تتبّع قيم الحالات الحدية (بداية الحلقة ونهايتها وتنسيق الطباعة)."};
  }

  if (verdict == domain::Verdict::RuntimeError) {
    return {"out_of_bounds",
            "توقف البرنامج بخطأ أثناء التشغيل؛ راجع المدخلات وحدود المصفوفات والعمليات الحسابية."};
  }

  return {};
}

} // namespace qalam::evaluator::usecases
