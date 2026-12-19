@build
Feature: Building a page
  As an editor of the site
  I want to drag widgets into a new page, set them up and publish it
  So that visitors see the page I built

  @critical
  Scenario: A new page built from widgets, published and seen by a visitor
    Given I am a logged in user with the "editor" user
    And I am editing a new page "Suite landing" in the builder
    When I add the "Heading" widget to the page
    Then the panel should edit the "Heading" widget
    When I set the "Title" control to "Welcome to the suite"
    And I set the "HTML Tag" control to "H1"
    And I open the "Style" tab of the panel
    And I set the "Alignment" control to "Center"
    Then the "Heading" widget should show "Welcome to the suite"
    And the "Heading" widget should have "text-align" set to "center"
    When I add the "Counter" widget to the page
    And I open the "Content" tab of the panel
    And I set the "Ending Number" control to "42"
    And I set the "Title" control to "Suite counter"
    Then the page should have 1 "Counter" widget
    And the builder history should list "Heading Added"
    When I publish the page in the builder
    Then I should see the builder message "Your Page is live"
    And the builder should not have unsaved changes
    And the page should be "Published" in the builder
    When I view the page from the builder
    Then the page should be made with the page builder
    And the "Heading" widget should show "Welcome to the suite"
    And the counter "Suite counter" should reach "42"

  Scenario: Widgets duplicated, deleted and saved as a draft
    Given I am a logged in user with the "editor" user
    And I am editing a new page "Suite drafts" in the builder
    When I add the "Counter" widget to the page
    And I duplicate the "Counter" widget
    Then the page should have 2 "Counter" widgets
    And the builder history should list "Counter Duplicate"
    When I delete the "Counter" widget
    Then the page should have 1 "Counter" widget
    When I save the page as a draft in the builder
    Then the builder should not have unsaved changes
    And the page should be "Draft" in the builder

  Scenario: The page settings hide the title of the page
    Given I am a logged in user with the "editor" user
    And I am editing a new page "Suite settings" in the builder
    When I open the page settings in the builder
    Then the panel should show "Page Settings"
    And the "Hide Title" control should be "off"
    When I set the "Hide Title" control to "on"
    Then the "Hide Title" control should be "on"
    And the builder should have unsaved changes
    When I set the "Hide Title" control to "off"
    Then the "Hide Title" control should be "off"
