export async function assertStep({ page, step, testCase }) {
  const rawTimeout = step.timeout ?? testCase?.settings?.timeout ?? 30000;
  const timeout = rawTimeout < 1000 ? rawTimeout * 1000 : rawTimeout;
  if (step.assertionType === "urlContains") {
    const url = page.url();
    const matchMode = step.match || "contains"; // 'contains' | 'equals' | 'regex'
    const caseSensitive = step.caseSensitive !== false; // default true

    let pass = false;
    if (typeof step.expected === "string") {
      let actual = url;
      let expected = step.expected;
      if (!caseSensitive) {
        actual = actual.toLowerCase();
        expected = expected.toLowerCase();
      }
      if (matchMode === "equals") {
        pass = actual === expected;
      } else if (matchMode === "regex") {
        try {
          const flags = step.regexFlags || (caseSensitive ? "" : "i");
          const re = new RegExp(step.expected, flags);
          pass = re.test(url);
        } catch (e) {
          pass = false;
        }
      } else {
        // contains by default
        pass = actual.includes(expected);
      }
    }
    if (!pass) throw new Error(`URL does not ${matchMode === 'equals' ? 'equal' : matchMode === 'regex' ? 'match' : 'contain'} '${step.expected}'`);
  } else if (step.assertionType === "elementExists") {
    // Ensure element appears (visible by default)
    try {
      await page.waitForSelector(step.selector, { state: "visible", timeout });
    } catch (e) {
      const errObj = {
        actual: "",
        element: step.selector,
        assertionError: `Element '${step.selector}' not found or not visible`,
      };
      throw errObj;
    }
  } else if (step.assertionType === "elementText") {
    // Wait for element, then verify its text contains expected
    try {
      await page.waitForSelector(step.selector, { state: "visible", timeout });
    } catch (e) {
      const errObj = {
        actual: "",
        element: step.selector,
        assertionError: `Element '${step.selector}' not found or not visible`,
      };
      throw errObj;
    }
    const text = await page.textContent(step.selector);
    const matchMode = step.match || "contains"; // 'contains' | 'equals' | 'regex'
    const caseSensitive = step.caseSensitive !== false; // default true

    let pass = false;
    if (text != null) {
      let actualText = String(text);
      let expectedText = String(step.expected ?? "");
      if (!caseSensitive) {
        actualText = actualText.toLowerCase();
        expectedText = expectedText.toLowerCase();
      }
      if (matchMode === "equals") {
        pass = actualText.trim() === expectedText.trim();
      } else if (matchMode === "regex") {
        try {
          const flags = step.regexFlags || (caseSensitive ? "" : "i");
          const re = new RegExp(step.expected, flags);
          pass = re.test(text);
        } catch (e) {
          // Invalid regex -> treat as failure
          pass = false;
        }
      } else {
        // contains (default)
        pass = expectedText.length === 0 ? actualText.length === 0 : actualText.includes(expectedText);
      }
    }

    if (!pass) {
      const errObj = {
        actual: text === null ? "" : text,
        element: step.selector,
        assertionError:
          matchMode === "equals"
            ? `Text does not equal '${step.expected}'`
            : matchMode === "regex"
            ? `Text does not match regex '${step.expected}'`
            : `Text does not contain '${step.expected}'`,
      };
      throw errObj;
    }
  } else if (step.assertionType === "elementVisible") {
    // Cek elemen visible sesuai selector dan condition
    const condition = step.condition || "visible"; // visible, hidden, attached, detached
    try {
      await page.waitForSelector(step.selector, { state: condition, timeout });
    } catch (e) {
      const errObj = {
        actual: "",
        element: step.selector,
        assertionError: `Element '${step.selector}' not found or not ${condition}`,
      };
      throw errObj;
    }
    // Jika expected ada, cek textContent dengan match mode
    if (typeof step.expected === "string") {
      const text = await page.textContent(step.selector);
      const matchMode = step.match || "contains";
      const caseSensitive = step.caseSensitive !== false;
      let pass = false;
      if (text != null) {
        let actualText = String(text);
        let expectedText = String(step.expected);
        if (!caseSensitive) {
          actualText = actualText.toLowerCase();
          expectedText = expectedText.toLowerCase();
        }
        if (matchMode === "equals") {
          pass = actualText.trim() === expectedText.trim();
        } else {
          // contains (default)
          pass = actualText.includes(expectedText);
        }
      }
      if (!pass) {
        const errObj = {
          actual: text === null ? "" : text,
          element: step.selector,
          assertionError:
            matchMode === "equals"
              ? `Text does not equal '${step.expected}'`
              : `Text does not contain '${step.expected}'`,
        };
        throw errObj;
      }
    }
  } else {
    throw new Error("Unknown assertionType");
  }
}
