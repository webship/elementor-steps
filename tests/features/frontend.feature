@frontend
Feature: The free widgets on the page a visitor sees
  As a visitor of the site
  I want the tabs, the accordion and the other widgets of a page to work
  So that I can read what the page offers

  Background:
    Given I am an anonymous user
    And I go to "/widgets/"

  @critical
  Scenario: The page is made with the builder and opens its tabs
    Then the page should be made with the page builder
    And the "Heading" widget should show "Widgets"
    And the "Overview" tab should be open
    And the open tab should show "Everything a small team needs."
    When I open the "Features" tab of the page
    Then the "Features" tab should be open
    And the "Overview" tab should not be open
    And the open tab should show "Drag, drop and publish."
    And the open tab should not show "Everything a small team needs."

  Scenario: The accordion opens and closes its items
    Then the "Shipping" accordion item should not be open
    When I open the "Returns" accordion item
    Then the "Returns" accordion item should be open with "Returns are free for thirty days."
    When I open the "Shipping" accordion item
    Then the "Shipping" accordion item should be open
    When I close the "Shipping" accordion item
    Then the "Shipping" accordion item should not be open

  Scenario: The counter, the progress bar, the alert and the links
    Then the counter "Projects finished" should reach "250+"
    And the progress bar "Design" should be at 75%
    And I should see the "Planned maintenance" alert box
    When I dismiss the "Planned maintenance" alert box
    Then I should not see the "Planned maintenance" alert box
    And the icon list item "Read the guide" should link to "/sample-page/"
    And the icon list item "Free updates" should not be a link
    And the page should have 1 "Button" widget

  Scenario: A page written without the builder
    Given I go to "/sample-page/"
    Then the page should not be made with the page builder
