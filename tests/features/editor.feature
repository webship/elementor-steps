@editor
Feature: The page builder
  As an editor of the site
  I want to open a page in the page builder, change it and look at it on every screen size
  So that I can build pages without writing code

  @critical
  Scenario: A page opens in the builder and shows its widgets
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then I should see the page builder editing "Builder Playground"
    And the builder should not have unsaved changes
    And the page should have 1 "Heading" widget
    And the page should have 1 "Button" widget
    When I select the "Heading" widget with "Playground heading"
    Then the panel should edit the "Heading" widget
    And the "Title" control should be "Playground heading"
    And the "HTML Tag" control should be "H2"

  @critical
  Scenario: A widget is changed, previewed, undone and redone
    Given I am a logged in user with the "editor" user
    And I am editing a new page "Suite undo" in the builder
    When I add the "Heading" widget to the page
    Then the "Heading" widget should show "Add Your Heading Text Here"
    When I set the "Title" control to "Changed by the suite"
    Then the "Heading" widget should show "Changed by the suite"
    And the builder should have unsaved changes
    And the preview of the changes should show "Changed by the suite"
    And the builder history should list "Heading Added"
    When I undo the last change in the builder
    Then the "Heading" widget should show "Add Your Heading Text Here"
    And the "Heading" widget should not show "Changed by the suite"
    When I redo the last change in the builder
    Then the "Heading" widget should show "Changed by the suite"

  Scenario: The widgets panel offers the free widgets and locks the paid ones
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the panel should show "Elements"
    When I search the widgets panel for "Count"
    Then the widgets panel should list "Counter"
    And the widgets panel should not list "Countdown"
    When I search the widgets panel for "Progress"
    Then the widgets panel should list "Progress Bar"

  Scenario: The page on a tablet and a mobile screen
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the builder should show the "Desktop" view
    When I switch the builder to the "Tablet" view
    Then the builder should show the "Tablet" view
    When I switch the builder to the "Mobile" view
    Then the builder should show the "Mobile" view
    And the "Button" widget should show "Playground button"
    When I switch the builder to the "Desktop" view
    Then the builder should show the "Desktop" view

  Scenario: Leaving the builder for the administration
    Given I am a logged in user with the "admin" user
    When I open the page "Widgets" in the builder
    And I exit the builder
    Then I should not see the page builder
    And I should see "Edit Page"
