import XCTest

final class StudioTest: XCTestCase {
    func testAngoraRepeatOpensAndRestoresAfterRelaunch() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        func openSample(_ name: String) {
            let options = web.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] %@", "Samples and settings")).firstMatch
            XCTAssertTrue(options.waitForExistence(timeout: 60))
            if !options.isHittable { web.swipeUp() }
            XCTAssertTrue(options.isHittable)
            options.tap()
            let sample = web.buttons[name]
            XCTAssertTrue(sample.waitForExistence(timeout: 5))
            if !sample.isHittable { web.swipeUp() }
            XCTAssertTrue(sample.isHittable)
            sample.tap()
            let loaded = web.buttons.matching(NSPredicate(format: "label CONTAINS %@", "· " + name + " ·")).firstMatch
            XCTAssertTrue(loaded.waitForExistence(timeout: 30))
        }
        openSample("Angora Rabbit")
        let dimensions = web.staticTexts["1440 × 1440 px"]
        XCTAssertTrue(dimensions.waitForExistence(timeout: 10))
        // Backgrounding flushes the current project through the iOS draft bridge.
        XCUIDevice.shared.press(.home)
        app.terminate()
        app.launch()
        XCTAssertTrue(dimensions.waitForExistence(timeout: 30))
        XCTAssertTrue(web.buttons.matching(NSPredicate(format: "label CONTAINS %@", "· Angora Rabbit ·")).firstMatch.exists)
        openSample("Ice Plum")
        XCUIDevice.shared.press(.home)
    }

    func testDesignScrollsFromPatternAndControlsBeforeOpeningInspector() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        let preview = web.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", "Pattern preview")).firstMatch
        let inspect = web.buttons["Inspect pattern"]
        // WebKit wraps the summary's text button in a disclosure button.
        // Wait for the loaded project's panel before interacting with it.
        let options = web.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] %@", "Samples and settings")).firstMatch
        XCTAssertTrue(options.waitForExistence(timeout: 60))
        if !options.isHittable { web.swipeUp() }
        let hittable = NSPredicate(format: "hittable == true")
        let ready = XCTNSPredicateExpectation(predicate: hittable, object: options)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 15), .completed)
        options.tap()
        web.swipeDown()

        XCTAssertTrue(preview.isHittable)
        XCTAssertTrue(inspect.isHittable)
        preview.tap()
        XCTAssertTrue(inspect.isHittable, "Tapping the preview should keep Design open.")
        let initialY = inspect.frame.midY
        let distance = min(88, preview.frame.height * 0.35)
        let patternStart = preview.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.65))
        patternStart.press(forDuration: 0.1, thenDragTo: patternStart.withOffset(CGVector(dx: 0, dy: -distance)),
                           withVelocity: .slow, thenHoldForDuration: 0.2)
        let scrolledY = inspect.frame.midY
        XCTAssertTrue(inspect.isHittable)
        XCTAssertLessThan(scrolledY, initialY - 15, "A drag over the pattern should scroll Design.")

        let openImage = web.buttons["Open image"]
        XCTAssertTrue(openImage.isHittable)
        let controlStart = openImage.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        controlStart.press(forDuration: 0.1, thenDragTo: controlStart.withOffset(CGVector(dx: 0, dy: distance)),
                           withVelocity: .slow, thenHoldForDuration: 0.2)
        XCTAssertGreaterThan(inspect.frame.midY, scrolledY + 15, "A drag over a control should scroll Design back.")

        inspect.tap()
        let flipLifts = web.buttons["Flip lifts"]
        XCTAssertTrue(flipLifts.waitForExistence(timeout: 5))
        XCTAssertTrue(flipLifts.isHittable)
    }

    func testSampleEditorAndAgentWorkshop() {
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        let project = web.buttons.matching(NSPredicate(format:"label CONTAINS[c] 'projects and help'")).firstMatch
        XCTAssertTrue(project.waitForExistence(timeout:30))
        let ice = web.descendants(matching:.any).matching(NSPredicate(format:"label CONTAINS[c] 'Ice Plum'")).firstMatch
        XCTAssertTrue(ice.waitForExistence(timeout:30))
        let agent = web.descendants(matching:.any).matching(NSPredicate(format:"label CONTAINS[c] 'Connect agent'")).firstMatch
        XCTAssertTrue(agent.waitForExistence(timeout:5))
        agent.tap()
        let account = web.descendants(matching:.any).matching(NSPredicate(format:"label ==[c] 'Connect ChatGPT'")).firstMatch
        XCTAssertTrue(account.waitForExistence(timeout:10))
        account.tap()
        let signIn = web.buttons.matching(NSPredicate(format:"label CONTAINS[c] 'Continue with ChatGPT'")).firstMatch
        XCTAssertTrue(signIn.waitForExistence(timeout:10))
    }
}
