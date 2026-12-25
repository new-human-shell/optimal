import XCTest

final class StudioTest: XCTestCase {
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
